"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_crypto_1 = require("node:crypto");
const express_1 = require("express");
const mongoose_1 = require("mongoose");
const zod_1 = require("zod");
const auth_1 = require("../middleware/auth");
const rateLimit_1 = require("../middleware/rateLimit");
const User_1 = require("../models/User");
const emailVerificationService_1 = require("../services/emailVerificationService");
const verificationCodeEmail_1 = require("../services/emailTemplates/verificationCodeEmail");
const firebaseAuth_1 = require("../services/firebaseAuth");
const safeErrorLog_1 = require("../services/safeErrorLog");
const mediaService_1 = require("../services/mediaService");
const userService_1 = require("../services/userService");
const profileCompletionService_1 = require("../services/profileCompletionService");
const router = (0, express_1.Router)();
const savedLocationInput = zod_1.z.object({
    countryId: zod_1.z.string().refine(mongoose_1.Types.ObjectId.isValid, 'Invalid country ID'),
    cityId: zod_1.z.string().refine(mongoose_1.Types.ObjectId.isValid, 'Invalid city ID'),
}).nullable();
function publicUser(user) {
    return {
        uid: user.uid,
        email: user.email,
        name: user.name,
        role: user.role,
        roles: user.roles ?? ['user'],
        activeContext: user.activeContext || 'user',
        requestedRole: user.requestedRole,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        locale: user.locale,
        country: user.country,
        city: user.city,
        verification: user.verification,
        privacy: user.privacy,
        accountStatus: user.accountStatus,
        emailVerified: user.emailVerified !== false,
        headline: user.headline || '',
        bio: user.bio || '',
        location: user.location || '',
        savedLocation: user.savedLocation,
        skills: user.skills ?? [],
        languages: user.languages ?? [],
        languageSkills: user.languageSkills ?? [],
        workExperience: user.workExperience ?? [],
        profilePhoto: user.profilePhoto || '',
        socialLinks: user.socialLinks || {},
    };
}
const HOUR_MS = 60 * 60 * 1000;
const TEN_MINUTES_MS = 10 * 60 * 1000;
// Registration sends email, so it is limited per client IP; the verification endpoints are limited per IP and per
// account on top of the per-code attempt and per-email send limits enforced in emailVerificationService.
const registerIpLimit = (0, rateLimit_1.rateLimit)({ name: 'register-ip', windowMs: HOUR_MS, max: 20, key: rateLimit_1.clientIp });
const verifyIpLimit = (0, rateLimit_1.rateLimit)({ name: 'otp-verify-ip', windowMs: TEN_MINUTES_MS, max: 30, key: rateLimit_1.clientIp });
const verifyAccountLimit = (0, rateLimit_1.rateLimit)({ name: 'otp-verify-uid', windowMs: TEN_MINUTES_MS, max: 15, key: (req) => req.user?.uid });
const sendIpLimit = (0, rateLimit_1.rateLimit)({ name: 'otp-send-ip', windowMs: TEN_MINUTES_MS, max: 10, key: rateLimit_1.clientIp });
const sendAccountLimit = (0, rateLimit_1.rateLimit)({ name: 'otp-send-uid', windowMs: TEN_MINUTES_MS, max: 6, key: (req) => req.user?.uid });
const discardIpLimit = (0, rateLimit_1.rateLimit)({ name: 'otp-discard-ip', windowMs: HOUR_MS, max: 10, key: rateLimit_1.clientIp });
function requestLocale(req, fallback) {
    const fromHeader = req.headers['accept-language']?.split(',')[0];
    return (0, verificationCodeEmail_1.toEmailLocale)(req.body?.locale) ?? (0, verificationCodeEmail_1.toEmailLocale)(fallback) ?? (0, verificationCodeEmail_1.toEmailLocale)(fromHeader) ?? 'sq';
}
function bearerToken(req) {
    const header = req.headers.authorization;
    return header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
}
function sendVerificationError(req, res, err) {
    if (err instanceof emailVerificationService_1.EmailVerificationError) {
        if (err.status >= 500)
            console.error(`[email-verification] ${req.method} ${req.originalUrl} -> ${err.status} ${err.code}`);
        if (err.retryAfterSeconds !== undefined)
            res.setHeader('Retry-After', String(err.retryAfterSeconds));
        return res.status(err.status).json(err.toJSON());
    }
    // `ref` ties the client's error to this log line. The log carries the error type, message and stack frames
    // (redacted), never the request body, the code or the user's email.
    const ref = (0, node_crypto_1.randomUUID)().slice(0, 8);
    console.error(`[email-verification] ${req.method} ${req.originalUrl} failed (ref ${ref}): ${(0, safeErrorLog_1.describeError)(err)}`);
    return res.status(500).json({ message: 'Server error', ref });
}
/** Sends the first code after sign-up. Never throws: the account exists either way and the screen can resend. */
async function startEmailVerification(user, locale) {
    try {
        await (0, emailVerificationService_1.issueVerificationCode)({ uid: user.uid, email: user.email, locale });
        return { required: true, sent: true, resendAvailableInSeconds: Math.ceil(emailVerificationService_1.RESEND_COOLDOWN_MS / 1000) };
    }
    catch (err) {
        if (err instanceof emailVerificationService_1.EmailVerificationError && (err.code === 'RESEND_COOLDOWN' || err.code === 'SEND_LIMIT')) {
            return { required: true, sent: false, resendAvailableInSeconds: err.retryAfterSeconds ?? 0 };
        }
        if (!(err instanceof emailVerificationService_1.EmailVerificationError)) {
            console.error(`[email-verification] could not issue the sign-up code: ${(0, safeErrorLog_1.describeError)(err)}`);
        }
        return { required: true, sent: false, deliveryFailed: true, resendAvailableInSeconds: 0 };
    }
}
/**
 * A retried sign-up for an email whose account is still unverified resumes that account instead of failing or
 * creating a duplicate — but only when the password matches, so it reveals nothing to someone else.
 */
async function resumePendingRegistration(input) {
    let auth;
    try {
        auth = await (0, firebaseAuth_1.firebaseSignIn)(input.email, input.password);
    }
    catch {
        return null;
    }
    const existing = await (0, userService_1.findUserByUid)(auth.localId);
    if (existing?.emailVerified)
        return null;
    const user = await (0, userService_1.upsertUser)({
        uid: auth.localId,
        email: auth.email,
        name: input.name,
        firstName: input.firstName,
        lastName: input.lastName,
        grantedRoles: existing ? undefined : ['user'],
        updateName: true,
        pendingEmailVerification: true,
    });
    return { auth, user };
}
router.post('/register', registerIpLimit, async (req, res) => {
    try {
        const { email, password, firstName, lastName } = req.body;
        if (!email?.trim() || !password || !firstName?.trim() || !lastName?.trim()) {
            return res.status(400).json({ message: 'Emri, mbiemri, email dhe fjalëkalimi janë të detyrueshme' });
        }
        if (password.length < 6) {
            return res.status(400).json({ message: 'Fjalëkalimi duhet të ketë të paktën 6 karaktere' });
        }
        const givenName = firstName.trim();
        const familyName = lastName.trim();
        const name = `${givenName} ${familyName}`;
        if (givenName.length > 80 || familyName.length > 80 || name.length > 160) {
            return res.status(400).json({ message: 'Emri ose mbiemri është shumë i gjatë' });
        }
        const locale = requestLocale(req);
        let auth;
        try {
            auth = await (0, firebaseAuth_1.firebaseSignUp)(email.trim(), password, name);
        }
        catch (err) {
            if (err instanceof firebaseAuth_1.FirebaseAuthError && err.firebaseCode === 'EMAIL_EXISTS') {
                const resumed = await resumePendingRegistration({ email: email.trim(), password, name, firstName: givenName, lastName: familyName });
                if (resumed) {
                    const emailVerification = await startEmailVerification(resumed.user, locale);
                    return res.status(200).json({ token: resumed.auth.idToken, user: publicUser(resumed.user), emailVerification });
                }
            }
            throw err;
        }
        const user = await (0, userService_1.upsertUser)({
            uid: auth.localId,
            email: auth.email,
            name,
            firstName: givenName,
            lastName: familyName,
            grantedRoles: ['user'],
            updateName: true,
            pendingEmailVerification: true,
        });
        const emailVerification = await startEmailVerification(user, locale);
        return res.status(201).json({
            token: auth.idToken,
            user: publicUser(user),
            emailVerification,
        });
    }
    catch (err) {
        return res.status(400).json({
            message: err instanceof Error ? err.message : 'Regjistrimi dështoi',
        });
    }
});
router.get('/email-verification/status', auth_1.requireAuthAllowUnverified, async (req, res) => {
    try {
        if (req.user.emailVerified)
            return res.json({ emailVerified: true, email: req.user.email });
        const status = await (0, emailVerificationService_1.verificationStatus)({ uid: req.user.uid, email: req.user.email });
        return res.json({ emailVerified: false, email: req.user.email, ...status });
    }
    catch (err) {
        return sendVerificationError(req, res, err);
    }
});
router.post('/email-verification/send', sendIpLimit, auth_1.requireAuthAllowUnverified, sendAccountLimit, async (req, res) => {
    try {
        if (req.user.emailVerified)
            throw new emailVerificationService_1.EmailVerificationError('EMAIL_ALREADY_VERIFIED');
        if (!req.user.email)
            return res.status(400).json({ message: 'Mungon email i llogarisë' });
        // A Firebase identity that never got an account record (interrupted sign-up) gets a pending one here.
        await (0, userService_1.upsertUser)({ uid: req.user.uid, email: req.user.email, name: req.user.name, pendingEmailVerification: true });
        const issued = await (0, emailVerificationService_1.issueVerificationCode)({ uid: req.user.uid, email: req.user.email, locale: requestLocale(req, req.user.locale) });
        return res.json({
            sent: true,
            expiresAt: issued.expiresAt.toISOString(),
            resendAvailableInSeconds: Math.ceil(emailVerificationService_1.RESEND_COOLDOWN_MS / 1000),
        });
    }
    catch (err) {
        return sendVerificationError(req, res, err);
    }
});
router.post('/email-verification/verify', verifyIpLimit, auth_1.requireAuthAllowUnverified, verifyAccountLimit, async (req, res) => {
    try {
        if (req.user.emailVerified)
            throw new emailVerificationService_1.EmailVerificationError('EMAIL_ALREADY_VERIFIED');
        await (0, emailVerificationService_1.verifyEmailCode)({ uid: req.user.uid, email: req.user.email, code: req.body?.code });
        const user = await (0, userService_1.findUserByUid)(req.user.uid);
        if (!user)
            return res.status(404).json({ message: 'Llogaria nuk u gjet' });
        return res.json({ user: publicUser(user) });
    }
    catch (err) {
        return sendVerificationError(req, res, err);
    }
});
/**
 * "Use a different email": discards the unverified sign-up (Firebase identity, account record and active code) so the
 * person can register again with the right address. Verified accounts can never be removed through this endpoint.
 */
router.delete('/email-verification/account', discardIpLimit, auth_1.requireAuthAllowUnverified, async (req, res) => {
    try {
        if (req.user.emailVerified)
            throw new emailVerificationService_1.EmailVerificationError('EMAIL_ALREADY_VERIFIED');
        await (0, firebaseAuth_1.firebaseDeleteAccount)(bearerToken(req));
        await User_1.User.deleteOne({ uid: req.user.uid, emailVerificationStatus: 'pending' });
        await (0, emailVerificationService_1.invalidateVerificationCode)(req.user.email);
        return res.status(204).end();
    }
    catch (err) {
        if (err instanceof firebaseAuth_1.FirebaseAuthError)
            return res.status(400).json({ message: err.message });
        return sendVerificationError(req, res, err);
    }
});
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email?.trim() || !password) {
            return res.status(400).json({ message: 'Email dhe fjalëkalimi janë të detyrueshme' });
        }
        const auth = await (0, firebaseAuth_1.firebaseSignIn)(email.trim(), password);
        const existing = await (0, userService_1.findUserByUid)(auth.localId);
        const user = await (0, userService_1.upsertUser)({
            uid: auth.localId,
            email: auth.email,
            name: existing?.name || auth.displayName || email.split('@')[0] || 'User',
            updateName: !existing,
            // A password identity without an account record (interrupted sign-up) has never proven its email.
            pendingEmailVerification: !existing,
        });
        return res.json({
            token: auth.idToken,
            user: publicUser(user),
        });
    }
    catch (err) {
        return res.status(401).json({
            message: err instanceof Error ? err.message : 'Hyrja dështoi',
        });
    }
});
const SOCIAL_MESSAGES = {
    google: {
        tokenMissing: 'Token i Google mungon',
        noEmail: 'Llogaria e Google nuk ka email',
        failed: 'Hyrja me Google dështoi',
    },
    apple: {
        tokenMissing: 'Token i Apple mungon',
        noEmail: 'Llogaria e Apple nuk ka email',
        failed: 'Hyrja me Apple dështoi',
    },
};
function cleanNamePart(value) {
    return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
}
/** The name an account gets when its provider shares none: never the random part of an Apple relay address. */
function fallbackName(email) {
    if (email.toLowerCase().endsWith('@privaterelay.appleid.com'))
        return 'Përdorues';
    return email.split('@')[0] || 'User';
}
/** Signs in with a Firebase ID token issued after a Google or Apple popup sign-in. */
function socialLogin(provider) {
    const messages = SOCIAL_MESSAGES[provider];
    return async (req, res) => {
        try {
            const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
            if (!idToken) {
                return res.status(400).json({ message: messages.tokenMissing });
            }
            const firebaseUser = await (0, firebaseAuth_1.firebaseVerifyIdToken)(idToken);
            if (!firebaseUser.email) {
                return res.status(400).json({ message: messages.noEmail });
            }
            // Apple shares the name only on the first sign-in, and only with the browser, which passes it on here.
            const sentFirstName = cleanNamePart(req.body?.firstName);
            const sentLastName = cleanNamePart(req.body?.lastName);
            const sharedName = firebaseUser.displayName?.trim() || [sentFirstName, sentLastName].filter(Boolean).join(' ');
            const existing = await (0, userService_1.findUserByUid)(firebaseUser.localId);
            const fallback = fallbackName(firebaseUser.email);
            const displayName = sharedName || fallback;
            const [splitFirst, ...rest] = displayName.split(/\s+/);
            const firstName = sentFirstName && !firebaseUser.displayName ? sentFirstName : splitFirst;
            const lastName = sentLastName && !firebaseUser.displayName ? sentLastName : rest.join(' ');
            // An account that only ever got a placeholder name takes the real one once the provider shares it.
            const hasPlaceholderName = Boolean(existing) && (!existing.name
                || existing.name === fallback
                || existing.name === firebaseUser.email.split('@')[0]);
            const takeSharedName = !existing || (hasPlaceholderName && Boolean(sharedName));
            const user = await (0, userService_1.upsertUser)({
                uid: firebaseUser.localId,
                email: firebaseUser.email,
                name: takeSharedName ? displayName : existing.name,
                firstName: takeSharedName ? firstName : existing?.firstName || firstName,
                lastName: takeSharedName ? lastName || undefined : existing?.lastName || lastName || undefined,
                updateName: takeSharedName,
                pendingEmailVerification: firebaseUser.emailVerified !== true,
            });
            // Google and Apple prove ownership of the address, which also completes a pending sign-up for the same email.
            if (!user.emailVerified && firebaseUser.emailVerified === true) {
                await (0, emailVerificationService_1.markEmailVerified)(user.uid);
                user.emailVerified = true;
            }
            return res.json({
                token: idToken,
                user: publicUser(user),
            });
        }
        catch (err) {
            return res.status(401).json({
                message: err instanceof Error ? err.message : messages.failed,
            });
        }
    };
}
router.post('/google', socialLogin('google'));
router.post('/apple', socialLogin('apple'));
router.post('/change-password', auth_1.requireAuth, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                message: 'Fjalëkalimi aktual dhe ai i ri janë të detyrueshme',
            });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({
                message: 'Fjalëkalimi i ri duhet të ketë të paktën 6 karaktere',
            });
        }
        if (currentPassword === newPassword) {
            return res.status(400).json({
                message: 'Fjalëkalimi i ri duhet të jetë i ndryshëm nga ai aktual',
            });
        }
        const email = req.user.email;
        if (!email) {
            return res.status(400).json({ message: 'Mungon email i llogarisë' });
        }
        const signedIn = await (0, firebaseAuth_1.firebaseSignIn)(email, currentPassword);
        if (signedIn.localId !== req.user.uid) {
            return res.status(403).json({ message: 'Nuk lejohet ndryshimi i fjalëkalimit' });
        }
        const updated = await (0, firebaseAuth_1.firebaseChangePassword)(signedIn.idToken, newPassword);
        return res.json({
            message: 'Fjalëkalimi u ndryshua me sukses',
            token: updated.idToken,
        });
    }
    catch (err) {
        return res.status(400).json({
            message: err instanceof Error ? err.message : 'Ndryshimi i fjalëkalimit dështoi',
        });
    }
});
router.patch('/me', auth_1.requireAuth, async (req, res) => {
    try {
        const { firstName, lastName, phone, locale, country, city, profileVisibility, marketingConsent, savedLocation, location, headline, bio, skills, languages, languageSkills, workExperience, socialLinks } = req.body;
        // Legacy profile clients still send a free-text `location`; only an object updates the saved selection.
        const locationInput = savedLocation !== undefined ? savedLocation : location && typeof location === 'object' ? location : undefined;
        const parsedLocation = locationInput === undefined ? undefined : savedLocationInput.parse(locationInput);
        const user = await (0, userService_1.updateOwnProfile)(req.user.uid, {
            firstName,
            lastName,
            phone,
            locale,
            country,
            city,
            profileVisibility,
            marketingConsent,
            savedLocation: parsedLocation,
            headline,
            bio,
            skills,
            languages,
            languageSkills,
            workExperience,
            socialLinks,
            legacyLocation: typeof location === 'string' ? location : undefined,
        });
        if (user.name !== req.user.name) {
            const header = req.headers.authorization;
            const idToken = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
            if (idToken) {
                try {
                    await (0, firebaseAuth_1.firebaseUpdateDisplayName)(idToken, user.name);
                }
                catch {
                    // Mongo is source of truth; Firebase displayName sync is best-effort
                }
            }
        }
        return res.json({ user: publicUser(user) });
    }
    catch (err) {
        return res.status(400).json({
            message: err instanceof Error ? err.message : 'Përditësimi i profilit dështoi',
        });
    }
});
router.post('/me/photo', auth_1.requireAuth, (0, mediaService_1.withImageUpload)(mediaService_1.imageUpload), async (req, res) => {
    let profilePhoto;
    try {
        profilePhoto = await (0, mediaService_1.storeUploadedFile)(req, 'profiles', req.user.uid, 'Zgjidh një foto për profilin');
        const user = await (0, userService_1.updateProfilePhoto)(req.user.uid, profilePhoto);
        return res.json({ user: publicUser(user) });
    }
    catch (error) {
        await (0, mediaService_1.deleteUpload)(profilePhoto);
        return res.status(400).json({
            message: error instanceof Error ? error.message : 'Ngarkimi i fotos dështoi',
        });
    }
});
router.post('/request-role', auth_1.requireAuth, async (req, res) => {
    try {
        const role = req.body?.role;
        if (role !== 'provider' && role !== 'company') {
            return res.status(400).json({ message: 'Mund të kërkosh vetëm rolin ofrues ose kompani' });
        }
        const user = await (0, userService_1.requestRoleChange)(req.user.uid, role);
        return res.json({ user: publicUser(user) });
    }
    catch (err) {
        return res.status(400).json({
            message: err instanceof Error ? err.message : 'Kërkesa për rol dështoi',
        });
    }
});
router.patch('/me/context', auth_1.requireAuth, async (req, res) => {
    try {
        const context = req.body?.context;
        if (context !== 'user' && context !== 'provider' && context !== 'company') {
            return res.status(400).json({ message: 'Konteksti nuk është i vlefshëm' });
        }
        const user = await (0, userService_1.setActiveContext)(req.user.uid, context);
        return res.json({ user: publicUser(user) });
    }
    catch (err) {
        return res.status(400).json({
            message: err instanceof Error ? err.message : 'Ndryshimi i kontekstit dështoi',
        });
    }
});
router.get('/me', auth_1.requireAuthAllowUnverified, async (req, res) => {
    try {
        const description = await (0, userService_1.ownDescriptionLimit)(req.user);
        return res.json({ user: { ...req.user, profileEditLimits: { description } } });
    }
    catch {
        return res.status(500).json({ message: 'profileDetails.loadError' });
    }
});
router.get('/me/profile-completion', auth_1.requireAuth, async (req, res) => {
    try {
        const profileType = (0, profileCompletionService_1.parseProfileType)(req.query.type);
        const completion = await (0, profileCompletionService_1.getProfileCompletion)(req.user.uid, profileType);
        return res.json({ completion });
    }
    catch (err) {
        return res.status(400).json({
            message: err instanceof Error ? err.message : 'Kompletimi i profilit nuk u ngarkua',
        });
    }
});
exports.default = router;
//# sourceMappingURL=auth.routes.js.map