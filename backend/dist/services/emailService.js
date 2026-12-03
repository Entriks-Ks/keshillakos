"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailDeliveryError = void 0;
exports.setEmailTransport = setEmailTransport;
exports.sendEmail = sendEmail;
exports.frontendUrl = frontendUrl;
const resend_1 = require("resend");
/** Thrown for any delivery problem. Its message is safe to log but is never returned to clients. */
class EmailDeliveryError extends Error {
    constructor(reason) {
        super(reason);
        this.name = 'EmailDeliveryError';
    }
}
exports.EmailDeliveryError = EmailDeliveryError;
let resendClient = null;
let resendClientKey = '';
// Env is read lazily so the key is picked up even if dotenv loads after this module is imported.
function resend() {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey)
        throw new EmailDeliveryError('RESEND_API_KEY is not configured');
    if (!resendClient || resendClientKey !== apiKey) {
        resendClient = new resend_1.Resend(apiKey);
        resendClientKey = apiKey;
    }
    return resendClient;
}
function sender() {
    const from = process.env.EMAIL_FROM?.trim();
    if (!from)
        throw new EmailDeliveryError('EMAIL_FROM is not configured');
    return from;
}
const resendTransport = async (email) => {
    let result;
    try {
        result = await resend().emails.send({ from: sender(), to: [email.to], subject: email.subject, html: email.html, text: email.text }, email.idempotencyKey ? { idempotencyKey: email.idempotencyKey } : undefined);
    }
    catch (err) {
        if (err instanceof EmailDeliveryError)
            throw err;
        throw new EmailDeliveryError(`Resend request failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (result.error) {
        throw new EmailDeliveryError(`Resend rejected the email: ${result.error.name ?? 'error'} ${result.error.message ?? ''}`.trim());
    }
};
let transport = resendTransport;
/** Test hook: swap the transport (pass nothing to restore Resend). */
function setEmailTransport(next) {
    transport = next ?? resendTransport;
}
async function sendEmail(email) {
    try {
        await transport(email);
    }
    catch (err) {
        throw err instanceof EmailDeliveryError
            ? err
            : new EmailDeliveryError(err instanceof Error ? err.message : String(err));
    }
}
/** Public web app origin used in email links; never trailing-slashed. */
function frontendUrl() {
    return (process.env.FRONTEND_URL?.trim() || 'http://localhost:5173').replace(/\/+$/, '');
}
//# sourceMappingURL=emailService.js.map