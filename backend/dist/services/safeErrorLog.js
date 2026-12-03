"use strict";
/**
 * Error descriptions that are safe to write to production logs.
 *
 * Provider and database messages can quote user data (MongoDB duplicate-key errors echo the key value, Resend
 * sometimes names the recipient), so email addresses and anything that looks like a 6-digit code are redacted.
 * Stack frames are kept: they hold file paths and line numbers, not request data.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.redactSensitive = redactSensitive;
exports.describeError = describeError;
const EMAIL_PATTERN = /[^\s@"'<>(){}[\],;:]+@[^\s@"'<>(){}[\],;:]+\.[^\s@"'<>(){}[\],;:]+/g;
const CODE_PATTERN = /(?<![\w-])\d{6}(?![\w-])/g;
const SECRET_PATTERN = /\bre_[A-Za-z0-9_]{8,}\b/g;
function redactSensitive(text) {
    return text
        .replace(SECRET_PATTERN, '[redacted-key]')
        .replace(EMAIL_PATTERN, '[redacted-email]')
        .replace(CODE_PATTERN, '[redacted-digits]');
}
/** One line: `Name[code]: message`, plus a few stack frames on following lines. */
function describeError(err, stackFrames = 4) {
    if (!(err instanceof Error))
        return redactSensitive(typeof err === 'string' ? err : 'non-Error value thrown');
    const details = err;
    const code = [details.code, details.codeName, details.firebaseCode]
        .filter((value) => typeof value === 'string' || typeof value === 'number')
        .join('/');
    const head = `${err.name || 'Error'}${code ? `[${code}]` : ''}: ${err.message || '(no message)'}`;
    const frames = (err.stack ?? '')
        .split('\n')
        .slice(1)
        .map((line) => line.trim())
        .filter((line) => line.startsWith('at '))
        .slice(0, stackFrames);
    return redactSensitive([head, ...frames.map((frame) => `    ${frame}`)].join('\n'));
}
//# sourceMappingURL=safeErrorLog.js.map