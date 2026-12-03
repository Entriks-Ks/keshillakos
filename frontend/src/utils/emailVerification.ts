/**
 * Helpers for the email verification screen. Free of React / i18next imports so node tests can import it.
 */

export const VERIFICATION_ERROR_CODES = [
  'EMAIL_NOT_VERIFIED',
  'EMAIL_ALREADY_VERIFIED',
  'OTP_FORMAT',
  'OTP_INVALID',
  'OTP_EXPIRED',
  'OTP_TOO_MANY_ATTEMPTS',
  'RESEND_COOLDOWN',
  'SEND_LIMIT',
  'EMAIL_DELIVERY_FAILED',
  'RATE_LIMITED',
  'VERIFICATION_UNAVAILABLE',
] as const

/** `verifyEmail.errors.<CODE>` for a known backend code, otherwise null (callers fall back to the API message). */
export function verificationErrorKey(code: unknown): string | null {
  return typeof code === 'string' && (VERIFICATION_ERROR_CODES as readonly string[]).includes(code)
    ? `verifyEmail.errors.${code}`
    : null
}

/** 75 → "1:15", 9 → "0:09". */
export function formatCountdown(totalSeconds: number): string {
  const seconds = Math.max(0, Math.ceil(totalSeconds))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
