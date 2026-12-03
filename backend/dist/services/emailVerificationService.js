"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailVerificationError = exports.EMAIL_VERIFICATION_MESSAGES = exports.MAX_SENDS_PER_WINDOW = exports.SEND_WINDOW_MS = exports.MAX_VERIFY_ATTEMPTS = exports.RESEND_COOLDOWN_MS = exports.OTP_TTL_MS = exports.OTP_LENGTH = void 0;
exports.logEmailVerificationConfig = logEmailVerificationConfig;
exports.generateOtp = generateOtp;
exports.isOtpFormat = isOtpFormat;
exports.issueVerificationCode = issueVerificationCode;
exports.verifyEmailCode = verifyEmailCode;
exports.markEmailVerified = markEmailVerified;
exports.verificationStatus = verificationStatus;
exports.invalidateVerificationCode = invalidateVerificationCode;
const node_crypto_1 = require("node:crypto");
const EmailVerificationCode_1 = require("../models/EmailVerificationCode");
const User_1 = require("../models/User");
const emailService_1 = require("./emailService");
const safeErrorLog_1 = require("./safeErrorLog");
const verificationCodeEmail_1 = require("./emailTemplates/verificationCodeEmail");
exports.OTP_LENGTH = 6;
exports.OTP_TTL_MS = 10 * 60 * 1000;
exports.RESEND_COOLDOWN_MS = 60 * 1000;
exports.MAX_VERIFY_ATTEMPTS = 5;
exports.SEND_WINDOW_MS = 60 * 60 * 1000;
exports.MAX_SENDS_PER_WINDOW = 5;
const PURGE_AFTER_MS = 24 * 60 * 60 * 1000;
/**
 * User-facing errors. Messages follow the backend convention (Albanian, translated on the web client through
 * `apiErrors.*`); `code` is the stable machine-readable identifier the verification screen keys off.
 */
exports.EMAIL_VERIFICATION_MESSAGES = {
    EMAIL_NOT_VERIFIED: 'Verifiko adresën e email-it për të vazhduar',
    EMAIL_ALREADY_VERIFIED: 'Email-i është verifikuar tashmë',
    OTP_FORMAT: 'Kodi duhet të ketë 6 shifra',
    OTP_INVALID: 'Kodi i verifikimit është i pasaktë',
    OTP_EXPIRED: 'Kodi i verifikimit nuk është më i vlefshëm. Kërko një kod të ri',
    OTP_TOO_MANY_ATTEMPTS: 'Shumë tentativa të pasakta. Kërko një kod të ri',
    RESEND_COOLDOWN: 'Prit pak para se të kërkosh një kod të ri',
    SEND_LIMIT: 'Ke kërkuar shumë kode. Provo përsëri më vonë',
    EMAIL_DELIVERY_FAILED: 'Email-i me kodin nuk u dërgua. Provo sërish pas pak',
    RATE_LIMITED: 'Shumë kërkesa. Provo përsëri më vonë',
    VERIFICATION_UNAVAILABLE: 'Verifikimi i email-it nuk është i disponueshëm për momentin. Provo sërish pas pak',
};
const STATUS = {
    EMAIL_NOT_VERIFIED: 403,
    EMAIL_ALREADY_VERIFIED: 409,
    OTP_FORMAT: 400,
    OTP_INVALID: 400,
    OTP_EXPIRED: 400,
    OTP_TOO_MANY_ATTEMPTS: 429,
    RESEND_COOLDOWN: 429,
    SEND_LIMIT: 429,
    EMAIL_DELIVERY_FAILED: 503,
    RATE_LIMITED: 429,
    VERIFICATION_UNAVAILABLE: 503,
};
class EmailVerificationError extends Error {
    constructor(code, extra = {}) {
        super(exports.EMAIL_VERIFICATION_MESSAGES[code]);
        this.name = 'EmailVerificationError';
        this.code = code;
        this.status = STATUS[code];
        this.retryAfterSeconds = extra.retryAfterSeconds;
        this.attemptsRemaining = extra.attemptsRemaining;
    }
    toJSON() {
        return {
            message: this.message,
            code: this.code,
            ...(this.retryAfterSeconds !== undefined ? { retryAfterSeconds: this.retryAfterSeconds } : {}),
            ...(this.attemptsRemaining !== undefined ? { attemptsRemaining: this.attemptsRemaining } : {}),
        };
    }
}
exports.EmailVerificationError = EmailVerificationError;
/* ── Hashing ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
const DERIVED_PEPPER_LABEL = 'keshillohu/email-verification/otp-pepper/v1';
let devSecret = null;
let derivedSecret = null;
const warned = new Set();
function warnOnce(key, message) {
    if (warned.has(key))
        return;
    warned.add(key);
    console.warn(message);
}
function otpSecretSource() {
    if (process.env.EMAIL_OTP_SECRET?.trim())
        return 'EMAIL_OTP_SECRET';
    if (process.env.RESEND_API_KEY?.trim())
        return 'derived-from-RESEND_API_KEY';
    return process.env.NODE_ENV === 'production' ? 'missing' : 'development-random';
}
/**
 * Codes are stored as HMAC-SHA256 keyed with a server-side secret (a "pepper"), so a database leak alone cannot be
 * brute-forced over the 10^6 code space. `EMAIL_OTP_SECRET` is preferred. Without it the key is derived from
 * `RESEND_API_KEY`, which is also server-only, stable across restarts and instances, and always present when emails
 * can be sent at all. Only when neither is configured does production refuse (a typed 503, never an unhandled 500).
 */
function otpSecret() {
    const configured = process.env.EMAIL_OTP_SECRET?.trim();
    if (configured)
        return Buffer.from(configured, 'utf8');
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey) {
        warnOnce('derived', '[email-verification] EMAIL_OTP_SECRET is not set; deriving the code-hashing key from RESEND_API_KEY. Set EMAIL_OTP_SECRET to keep the two independent.');
        if (!derivedSecret || derivedSecret.from !== resendKey) {
            derivedSecret = { from: resendKey, key: (0, node_crypto_1.createHmac)('sha256', resendKey).update(DERIVED_PEPPER_LABEL).digest() };
        }
        return derivedSecret.key;
    }
    if (process.env.NODE_ENV === 'production') {
        console.error('[email-verification] cannot hash codes: neither EMAIL_OTP_SECRET nor RESEND_API_KEY is configured.');
        throw new EmailVerificationError('VERIFICATION_UNAVAILABLE');
    }
    warnOnce('dev', '[email-verification] EMAIL_OTP_SECRET is not set; using a per-process development secret.');
    devSecret ?? (devSecret = (0, node_crypto_1.randomBytes)(32));
    return devSecret;
}
/**
 * Logs (once, at startup) which settings the verification flow will use, without printing any secret, so a broken
 * deployment is visible in the host's logs before the first user hits it.
 */
function logEmailVerificationConfig() {
    const from = process.env.EMAIL_FROM?.trim();
    const fromDomain = from?.match(/@([^\s>]+)>?\s*$/)?.[1];
    const lines = [
        `RESEND_API_KEY ${process.env.RESEND_API_KEY?.trim() ? 'set' : 'MISSING'}`,
        `EMAIL_FROM ${from ? `set (domain ${fromDomain ?? 'unparsed'})` : 'MISSING'}`,
        `FRONTEND_URL ${process.env.FRONTEND_URL?.trim() ? (0, emailService_1.frontendUrl)() : `not set (links use ${(0, emailService_1.frontendUrl)()})`}`,
        `code hashing key: ${otpSecretSource()}`,
        `TRUST_PROXY ${process.env.TRUST_PROXY?.trim() || 'not set'}`,
    ];
    console.log(`[email-verification] config: ${lines.join('; ')}`);
    if (process.env.NODE_ENV === 'production' && (!process.env.RESEND_API_KEY?.trim() || !from)) {
        console.error('[email-verification] RESEND_API_KEY and EMAIL_FROM are required in production; verification emails cannot be sent.');
    }
    if (process.env.RENDER && !process.env.TRUST_PROXY?.trim()) {
        console.warn('[email-verification] Running on Render without TRUST_PROXY: per-IP rate limits see the proxy address, so all clients share one limit. Set TRUST_PROXY.');
    }
}
function hashCode(uid, codeId, code) {
    return (0, node_crypto_1.createHmac)('sha256', otpSecret()).update(`${uid}:${codeId}:${code}`).digest('hex');
}
function codeMatches(doc, code) {
    const expected = Buffer.from(doc.codeHash, 'hex');
    const actual = Buffer.from(hashCode(doc.uid, doc.codeId, code), 'hex');
    return expected.length === actual.length && (0, node_crypto_1.timingSafeEqual)(expected, actual);
}
function generateOtp() {
    return (0, node_crypto_1.randomInt)(0, 10 ** exports.OTP_LENGTH).toString().padStart(exports.OTP_LENGTH, '0');
}
function isOtpFormat(value) {
    return typeof value === 'string' && /^\d{6}$/.test(value);
}
function secondsUntil(date, now) {
    return Math.max(1, Math.ceil((date.getTime() - now.getTime()) / 1000));
}
function normalizeEmail(email) {
    return email.trim().toLowerCase();
}
function isDuplicateKeyError(err) {
    return typeof err === 'object' && err !== null && err.code === 11000;
}
/**
 * Creates a fresh code (invalidating any previous one) and emails it. Enforces the resend cooldown and the per-email
 * hourly send limit. When delivery fails the new code is invalidated and the cooldown is released, so the account is
 * never left with a code the user did not receive and can retry straight away.
 */
async function issueVerificationCode(input) {
    const now = input.now ?? new Date();
    const email = normalizeEmail(input.email);
    otpSecret(); // fail fast (typed) on missing configuration, before any state changes
    const existing = await EmailVerificationCode_1.EmailVerificationCode.findOne({ email });
    let windowStartedAt = now;
    let sendsInWindow = 1;
    if (existing) {
        const lastSentAt = existing.lastSentAt ? new Date(existing.lastSentAt) : null;
        if (lastSentAt && now.getTime() - lastSentAt.getTime() < exports.RESEND_COOLDOWN_MS) {
            throw new EmailVerificationError('RESEND_COOLDOWN', {
                retryAfterSeconds: secondsUntil(new Date(lastSentAt.getTime() + exports.RESEND_COOLDOWN_MS), now),
            });
        }
        const windowStart = new Date(existing.sendWindowStartedAt);
        if (now.getTime() - windowStart.getTime() < exports.SEND_WINDOW_MS) {
            if (existing.sendsInWindow >= exports.MAX_SENDS_PER_WINDOW) {
                throw new EmailVerificationError('SEND_LIMIT', {
                    retryAfterSeconds: secondsUntil(new Date(windowStart.getTime() + exports.SEND_WINDOW_MS), now),
                });
            }
            windowStartedAt = windowStart;
            sendsInWindow = existing.sendsInWindow + 1;
        }
    }
    const code = (input.generate ?? generateOtp)();
    if (!isOtpFormat(code))
        throw new Error('Invalid OTP generator output');
    const codeId = (0, node_crypto_1.randomUUID)();
    const expiresAt = new Date(now.getTime() + exports.OTP_TTL_MS);
    const fields = {
        uid: input.uid,
        codeHash: hashCode(input.uid, codeId, code),
        codeId,
        expiresAt,
        attempts: 0,
        lastSentAt: now,
        consumedAt: null,
        sendWindowStartedAt: windowStartedAt,
        sendsInWindow,
        purgeAt: new Date(now.getTime() + PURGE_AFTER_MS),
    };
    if (existing) {
        // Optimistic concurrency: only the request that still sees the row it read wins; a concurrent resend loses.
        const replaced = await EmailVerificationCode_1.EmailVerificationCode.findOneAndUpdate({ _id: existing._id, codeId: existing.codeId }, { $set: fields }, { new: true });
        if (!replaced) {
            throw new EmailVerificationError('RESEND_COOLDOWN', { retryAfterSeconds: Math.ceil(exports.RESEND_COOLDOWN_MS / 1000) });
        }
    }
    else {
        try {
            await EmailVerificationCode_1.EmailVerificationCode.create({ email, ...fields });
        }
        catch (err) {
            if (isDuplicateKeyError(err)) {
                throw new EmailVerificationError('RESEND_COOLDOWN', { retryAfterSeconds: Math.ceil(exports.RESEND_COOLDOWN_MS / 1000) });
            }
            throw err;
        }
    }
    const message = (0, verificationCodeEmail_1.verificationCodeEmail)({ code, locale: input.locale, expiresInMinutes: exports.OTP_TTL_MS / 60000 });
    try {
        await (0, emailService_1.sendEmail)({ to: email, subject: message.subject, html: message.html, text: message.text, idempotencyKey: `email-verification/${codeId}` });
    }
    catch (err) {
        // Never log the code or provider payloads; the reason is redacted (providers may quote the recipient).
        console.error(`[email-verification] delivery failed: ${(0, safeErrorLog_1.describeError)(err, 0)}`);
        await EmailVerificationCode_1.EmailVerificationCode.updateOne({ email, codeId }, {
            $set: {
                expiresAt: now,
                lastSentAt: existing?.lastSentAt ?? null,
                sendWindowStartedAt: existing ? existing.sendWindowStartedAt : windowStartedAt,
                sendsInWindow: Math.max(0, sendsInWindow - 1),
            },
        }).catch(() => undefined);
        throw new EmailVerificationError('EMAIL_DELIVERY_FAILED');
    }
    return { expiresAt, resendAvailableAt: new Date(now.getTime() + exports.RESEND_COOLDOWN_MS) };
}
/* ── Verify ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * Checks a code and, on success, activates the account. Every attempt is claimed atomically *before* the code is
 * compared, so parallel guesses cannot exceed the attempt limit, and the code is consumed with a conditional update,
 * so two parallel correct submissions can never both succeed.
 */
async function verifyEmailCode(input) {
    if (!isOtpFormat(input.code))
        throw new EmailVerificationError('OTP_FORMAT');
    otpSecret(); // a configuration problem must not burn one of the user's attempts
    const now = input.now ?? new Date();
    const email = normalizeEmail(input.email);
    const claimed = await EmailVerificationCode_1.EmailVerificationCode.findOneAndUpdate({ email, uid: input.uid, consumedAt: null, expiresAt: { $gt: now }, attempts: { $lt: exports.MAX_VERIFY_ATTEMPTS } }, { $inc: { attempts: 1 } }, { new: true });
    if (!claimed) {
        const current = await EmailVerificationCode_1.EmailVerificationCode.findOne({ email, uid: input.uid });
        if (current && !current.consumedAt && new Date(current.expiresAt) > now && current.attempts >= exports.MAX_VERIFY_ATTEMPTS) {
            throw new EmailVerificationError('OTP_TOO_MANY_ATTEMPTS');
        }
        throw new EmailVerificationError('OTP_EXPIRED');
    }
    if (!codeMatches(claimed, input.code)) {
        const attemptsRemaining = Math.max(0, exports.MAX_VERIFY_ATTEMPTS - claimed.attempts);
        if (attemptsRemaining === 0)
            throw new EmailVerificationError('OTP_TOO_MANY_ATTEMPTS');
        throw new EmailVerificationError('OTP_INVALID', { attemptsRemaining });
    }
    const consumed = await EmailVerificationCode_1.EmailVerificationCode.findOneAndUpdate({ _id: claimed._id, codeId: claimed.codeId, consumedAt: null }, { $set: { consumedAt: now } }, { new: true });
    if (!consumed)
        throw new EmailVerificationError('OTP_EXPIRED');
    try {
        await markEmailVerified(input.uid);
    }
    catch (err) {
        // Give the code back so the user is not stuck with a consumed code and an unverified account.
        await EmailVerificationCode_1.EmailVerificationCode.updateOne({ _id: claimed._id, codeId: claimed.codeId }, { $set: { consumedAt: null } }).catch(() => undefined);
        throw err;
    }
}
async function markEmailVerified(uid) {
    await User_1.User.updateOne({ uid }, { $set: { emailVerificationStatus: 'verified', 'verification.email': true } });
}
/* ── Status / cleanup ────────────────────────────────────────────────────────────────────────────────────────────── */
async function verificationStatus(input) {
    const now = input.now ?? new Date();
    const doc = await EmailVerificationCode_1.EmailVerificationCode.findOne({ email: normalizeEmail(input.email), uid: input.uid });
    const active = Boolean(doc && !doc.consumedAt && new Date(doc.expiresAt) > now && doc.attempts < exports.MAX_VERIFY_ATTEMPTS);
    const lastSentAt = doc?.lastSentAt ? new Date(doc.lastSentAt) : null;
    const cooldownEnds = lastSentAt ? lastSentAt.getTime() + exports.RESEND_COOLDOWN_MS : 0;
    return {
        hasActiveCode: active,
        expiresAt: active && doc ? new Date(doc.expiresAt).toISOString() : null,
        resendAvailableInSeconds: cooldownEnds > now.getTime() ? secondsUntil(new Date(cooldownEnds), now) : 0,
    };
}
/** Invalidates the active code but keeps the send counters, so discarding and re-registering cannot bypass limits. */
async function invalidateVerificationCode(email, now = new Date()) {
    await EmailVerificationCode_1.EmailVerificationCode.updateOne({ email: normalizeEmail(email) }, { $set: { expiresAt: now, consumedAt: now } });
}
//# sourceMappingURL=emailVerificationService.js.map