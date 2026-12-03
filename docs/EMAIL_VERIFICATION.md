# Sign-up email verification (6-digit code)

New email/password accounts must confirm their address with a 6-digit code before they can use the platform.
Identity stays in Firebase; the gate lives on the MongoDB `User` record.

## Flow

1. `POST /api/auth/register` creates the Firebase identity and a `User` with `emailVerificationStatus: 'pending'`,
   then emails a code through Resend. The response carries `token`, `user` (`emailVerified: false`) and
   `emailVerification: { required, sent, deliveryFailed?, resendAvailableInSeconds }`.
2. The web app sends pending sessions to the verification screen (`/verifiko-emailin`, `/en/verify-email`,
   `/de/e-mail-bestaetigen`).
3. `POST /api/auth/email-verification/verify` with `{ code }` checks the code and sets
   `emailVerificationStatus: 'verified'` and `verification.email: true`.

Returning later: logging in with email/password returns the pending account; the screen restores the countdown and,
if no usable code is left, sends a new one automatically. Retrying registration with the same email and password
resumes the pending account instead of creating a duplicate.

## Endpoints

All require `Authorization: Bearer <Firebase ID token>` and work for unverified accounts.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/auth/email-verification/status` | `{ emailVerified, email, hasActiveCode, expiresAt, resendAvailableInSeconds }` |
| POST | `/api/auth/email-verification/send` | Send a new code (`{ locale? }`: `sq`, `en`, `de`) |
| POST | `/api/auth/email-verification/verify` | Confirm `{ code }`; returns `{ user }` |
| DELETE | `/api/auth/email-verification/account` | "Use a different email": deletes the unverified sign-up (Firebase identity + record). Refused for verified accounts. |

Errors are `{ message, code, retryAfterSeconds?, attemptsRemaining? }` with codes `OTP_FORMAT`, `OTP_INVALID`,
`OTP_EXPIRED`, `OTP_TOO_MANY_ATTEMPTS`, `RESEND_COOLDOWN`, `SEND_LIMIT`, `EMAIL_DELIVERY_FAILED`, `RATE_LIMITED`,
`EMAIL_ALREADY_VERIFIED`, `VERIFICATION_UNAVAILABLE` (503, server misconfigured). Unexpected failures return
`500 { message: 'Server error', ref }`; `ref` matches the server log line. Every other `requireAuth` route (and the Socket.IO handshake) answers
`403 { code: 'EMAIL_NOT_VERIFIED' }` for pending accounts. `GET /api/auth/me` stays available.

## Security rules

- Code: 6 digits from `crypto.randomInt`; valid 10 minutes; at most 5 wrong attempts; a new code replaces the old one.
- Storage: only `HMAC-SHA256(EMAIL_OTP_SECRET, uid:codeId:code)` is stored (`emailverificationcodes`, one row per email,
  purged by a TTL index 24 h after the last send).
- Resend cooldown 60 s; at most 5 codes per email per hour (survives discarding and re-registering).
- Attempts are claimed atomically before comparing, and the code is consumed with a conditional update, so parallel
  requests can neither exceed the attempt limit nor use one code twice.
- Per-process rate limits: register 20/h per IP; verify 30/10 min per IP and 15/10 min per account; send 10/10 min per
  IP and 6/10 min per account. Set `TRUST_PROXY` behind a proxy so these see the client IP.
- Codes never appear in API responses or logs. Delivery failures invalidate the new code, release the cooldown and
  return a generic `EMAIL_DELIVERY_FAILED`; the account is never verified without a correct code.

## Existing accounts

Accounts created before this change have no `emailVerificationStatus` and are treated as verified, so nothing changes
for them. No migration is required. Google sign-in with a Google-verified address is not gated (and completes a pending
sign-up for the same address). A Firebase identity with no `User` record is treated as unverified.

## Configuration

| Variable | Required | Notes |
| --- | --- | --- |
| `RESEND_API_KEY` | yes | Resend API key with sending access. Backend only. |
| `EMAIL_FROM` | yes | Sender on a domain verified in Resend, e.g. `Këshillohu <no-reply@your-domain>`. |
| `FRONTEND_URL` | yes | Web app origin for the link in the email (defaults to `http://localhost:5173`). |
| `EMAIL_OTP_SECRET` | recommended | Long random secret used to hash codes. If unset, the key is derived from `RESEND_API_KEY` (so rotating that key also invalidates outstanding codes). With neither set, production answers `503 VERIFICATION_UNAVAILABLE`; development uses a per-process secret. |
| `TRUST_PROXY` | behind a proxy | Express `trust proxy` value (`1`, `true`, or trusted addresses). |

### Resend setup

1. Create a Resend account and add your sending domain under **Domains**; add the DNS records it shows (SPF/DKIM, and
   ideally DMARC) and wait until the domain is **Verified**.
2. Create an API key under **API Keys** with *Sending access* (optionally restricted to that domain).
3. Set `RESEND_API_KEY`, `EMAIL_FROM` (an address on the verified domain) and `FRONTEND_URL` in the backend
   environment, plus `EMAIL_OTP_SECRET` and, if applicable, `TRUST_PROXY`.
4. Restart the backend and check the startup line `[email-verification] config: …` in the logs: it says which
   settings are present (never their values). Then register a test account and check the email arrives; Resend's **Emails** log shows deliveries.

## Diagnosing production failures

- Startup logs one `[email-verification] config:` line (key present or missing, sender domain, frontend URL, hashing-key
  source, `TRUST_PROXY`), plus a warning when running on Render without `TRUST_PROXY`.
- Every verification failure that is not a normal user error is logged as
  `[email-verification] <METHOD> <path> failed (ref <id>): <ErrorType>[<code>]: <message>` with a few stack frames.
  Email addresses, 6-digit numbers and Resend keys are redacted; request bodies are never logged.
- Resend rejections are logged as `[email-verification] delivery failed: …` with Resend's reason (for example an
  unverified sender domain) and answered `503 EMAIL_DELIVERY_FAILED`.
