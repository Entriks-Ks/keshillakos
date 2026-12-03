"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VERIFY_EMAIL_PATHS = exports.EMAIL_LOCALES = void 0;
exports.toEmailLocale = toEmailLocale;
exports.verificationCodeEmail = verificationCodeEmail;
const emailService_1 = require("../emailService");
exports.EMAIL_LOCALES = ['sq', 'en', 'de'];
function toEmailLocale(value) {
    if (typeof value !== 'string')
        return null;
    const base = value.trim().toLowerCase().slice(0, 2);
    return exports.EMAIL_LOCALES.includes(base) ? base : null;
}
/** Localised verification page; keep in sync with `verifyEmail` in frontend/src/routes/routeMap.ts. */
exports.VERIFY_EMAIL_PATHS = {
    sq: '/verifiko-emailin',
    en: '/en/verify-email',
    de: '/de/e-mail-bestaetigen',
};
const COPY = {
    sq: {
        subject: 'Kodi i verifikimit për Këshillohu',
        preheader: 'Përdor këtë kod për të përfunduar regjistrimin.',
        heading: 'Verifiko adresën e email-it',
        intro: 'Faleminderit që u regjistrove në Këshillohu. Shkruaj kodin më poshtë për të përfunduar krijimin e llogarisë.',
        codeLabel: 'Kodi yt i verifikimit',
        expiry: (minutes) => `Kodi skadon pas ${minutes} minutash.`,
        button: 'Hap faqen e verifikimit',
        doNotShare: 'Mos e ndaj këtë kod me askënd. Ekipi i Këshillohu nuk do ta kërkojë kurrë.',
        ignore: 'Nëse nuk ke kërkuar të regjistrohesh në Këshillohu, mund ta injorosh këtë email. Llogaria nuk aktivizohet pa këtë kod.',
        footer: 'Ky është një email automatik nga Këshillohu.',
    },
    en: {
        subject: 'Your Keshillohu verification code',
        preheader: 'Use this code to finish signing up.',
        heading: 'Verify your email',
        intro: 'Thanks for signing up for Keshillohu. Enter the code below to finish creating your account.',
        codeLabel: 'Your verification code',
        expiry: (minutes) => `This code expires in ${minutes} minutes.`,
        button: 'Open the verification page',
        doNotShare: 'Do not share this code with anyone. The Keshillohu team will never ask for it.',
        ignore: 'If you did not try to sign up for Keshillohu, you can safely ignore this email. The account will not be activated without this code.',
        footer: 'This is an automated email from Keshillohu.',
    },
    de: {
        subject: 'Dein Bestätigungscode für Keshillohu',
        preheader: 'Mit diesem Code schließt du deine Registrierung ab.',
        heading: 'Bestätige deine E-Mail-Adresse',
        intro: 'Danke für deine Registrierung bei Keshillohu. Gib den folgenden Code ein, um dein Konto fertig einzurichten.',
        codeLabel: 'Dein Bestätigungscode',
        expiry: (minutes) => `Der Code läuft in ${minutes} Minuten ab.`,
        button: 'Bestätigungsseite öffnen',
        doNotShare: 'Gib diesen Code an niemanden weiter. Das Keshillohu-Team wird nie danach fragen.',
        ignore: 'Wenn du dich nicht bei Keshillohu registrieren wolltest, kannst du diese E-Mail ignorieren. Ohne diesen Code wird das Konto nicht aktiviert.',
        footer: 'Dies ist eine automatische E-Mail von Keshillohu.',
    },
};
function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function verificationCodeEmail(input) {
    const copy = COPY[input.locale];
    const verifyUrl = `${(0, emailService_1.frontendUrl)()}${exports.VERIFY_EMAIL_PATHS[input.locale]}`;
    const e = escapeHtml;
    // Spaced digits read better and stop clients from auto-linking the code as a phone number.
    const spacedCode = input.code.split('').join('&#8202;');
    const html = `<!doctype html>
<html lang="${input.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${e(copy.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f6fb;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${e(copy.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f6fb;">
  <tr>
    <td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border:1px solid #e3e7f1;border-radius:16px;">
        <tr>
          <td style="padding:32px 32px 8px 32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
            <div style="font-size:20px;font-weight:800;letter-spacing:-0.01em;color:#070b28;">Këshillohu</div>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 32px 0 32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#070b28;">
            <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.3;font-weight:700;">${e(copy.heading)}</h1>
            <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#3d4361;">${e(copy.intro)}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:0 32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1f4ff;border-radius:12px;">
              <tr>
                <td align="center" style="padding:20px 16px;">
                  <div style="font-size:13px;font-weight:600;color:#5a6182;margin-bottom:8px;">${e(copy.codeLabel)}</div>
                  <div style="font-family:'SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace;font-size:34px;line-height:1.2;font-weight:700;letter-spacing:0.3em;color:#0a21c0;">${spacedCode}</div>
                </td>
              </tr>
            </table>
            <p style="margin:16px 0 0 0;font-size:14px;line-height:1.5;color:#3d4361;">${e(copy.expiry(input.expiresInMinutes))}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 32px 0 32px;">
            <a href="${e(verifyUrl)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#0a21c0;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;text-decoration:none;">${e(copy.button)}</a>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px 32px 32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
            <p style="margin:0 0 10px 0;font-size:13px;line-height:1.6;color:#5a6182;">${e(copy.doNotShare)}</p>
            <p style="margin:0;font-size:13px;line-height:1.6;color:#5a6182;">${e(copy.ignore)}</p>
          </td>
        </tr>
      </table>
      <p style="margin:16px 0 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;color:#8a90aa;">${e(copy.footer)}</p>
    </td>
  </tr>
</table>
</body>
</html>`;
    const text = [
        copy.heading,
        '',
        copy.intro,
        '',
        `${copy.codeLabel}: ${input.code}`,
        copy.expiry(input.expiresInMinutes),
        '',
        `${copy.button}: ${verifyUrl}`,
        '',
        copy.doNotShare,
        copy.ignore,
        '',
        copy.footer,
    ].join('\n');
    return { subject: copy.subject, html, text };
}
//# sourceMappingURL=verificationCodeEmail.js.map