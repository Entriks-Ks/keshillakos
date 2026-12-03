"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
exports.requireAuthAllowUnverified = requireAuthAllowUnverified;
exports.optionalAuth = optionalAuth;
exports.requireRole = requireRole;
const firebaseAuth_1 = require("../services/firebaseAuth");
const userService_1 = require("../services/userService");
const emailVerificationService_1 = require("../services/emailVerificationService");
/**
 * Authenticates the Firebase ID token and loads the account. Accounts with a pending sign-up email verification are
 * rejected with `403 EMAIL_NOT_VERIFIED`, so every protected route enforces verification server-side.
 */
function requireAuth(req, res, next) {
    return authenticate(req, res, next, false);
}
/** Like `requireAuth`, but lets unverified accounts through. Only for the verification flow and `GET /auth/me`. */
function requireAuthAllowUnverified(req, res, next) {
    return authenticate(req, res, next, true);
}
async function authenticate(req, res, next, allowUnverified) {
    try {
        const header = req.headers.authorization;
        if (!header?.startsWith('Bearer ')) {
            return res.status(401).json({ message: 'Mungon tokeni i autentifikimit' });
        }
        const idToken = header.slice('Bearer '.length).trim();
        const firebaseUser = await (0, firebaseAuth_1.firebaseVerifyIdToken)(idToken);
        const dbUser = await (0, userService_1.findUserByUid)(firebaseUser.localId);
        const publicUser = (0, userService_1.toPublicUser)({
            uid: firebaseUser.localId,
            email: firebaseUser.email || dbUser?.email || '',
            name: dbUser?.name || firebaseUser.displayName || 'User',
            role: dbUser?.role ?? 'user',
            roles: dbUser?.roles,
            activeContext: dbUser?.activeContext,
            requestedRole: dbUser?.requestedRole,
            firstName: dbUser?.firstName,
            lastName: dbUser?.lastName,
            phone: dbUser?.phone,
            locale: dbUser?.locale,
            country: dbUser?.country,
            city: dbUser?.city,
            verification: dbUser?.verification,
            privacy: dbUser?.privacy,
            accountStatus: dbUser?.accountStatus,
            // A Firebase identity without an account record never went through register/login; it must verify first.
            emailVerified: dbUser ? dbUser.emailVerified : false,
            headline: dbUser?.headline,
            bio: dbUser?.bio,
            location: dbUser?.location,
            savedLocation: dbUser?.savedLocation,
            skills: dbUser?.skills,
            languages: dbUser?.languages,
            languageSkills: dbUser?.languageSkills,
            workExperience: dbUser?.workExperience,
            profilePhoto: dbUser?.profilePhoto,
            socialLinks: dbUser?.socialLinks,
            createdAt: dbUser?.createdAt,
        });
        if (publicUser.accountStatus !== 'active') {
            return res.status(403).json({ message: 'Llogaria nuk është aktive' });
        }
        if (!allowUnverified && !publicUser.emailVerified) {
            return res.status(403).json({ message: emailVerificationService_1.EMAIL_VERIFICATION_MESSAGES.EMAIL_NOT_VERIFIED, code: 'EMAIL_NOT_VERIFIED' });
        }
        req.user = {
            uid: publicUser.uid,
            email: publicUser.email,
            name: publicUser.name,
            firstName: publicUser.firstName,
            lastName: publicUser.lastName,
            phone: publicUser.phone,
            locale: publicUser.locale,
            country: publicUser.country,
            city: publicUser.city,
            verification: publicUser.verification,
            privacy: publicUser.privacy,
            role: publicUser.role,
            roles: publicUser.roles ?? ['user'],
            activeContext: publicUser.activeContext,
            requestedRole: publicUser.requestedRole,
            accountStatus: publicUser.accountStatus ?? 'active',
            emailVerified: publicUser.emailVerified,
            headline: publicUser.headline || '',
            bio: publicUser.bio || '',
            location: publicUser.location || '',
            savedLocation: publicUser.savedLocation,
            skills: publicUser.skills ?? [],
            languages: publicUser.languages ?? [],
            languageSkills: publicUser.languageSkills,
            workExperience: publicUser.workExperience,
            profilePhoto: publicUser.profilePhoto || '',
            socialLinks: publicUser.socialLinks || {},
        };
        next();
    }
    catch (err) {
        return res.status(401).json({
            message: err instanceof Error ? err.message : 'Autentifikim i dështuar',
        });
    }
}
/**
 * Attaches req.user when a valid token is sent, but never rejects the request: public routes use it to tailor the
 * response (e.g. `isMine` on anonymous community posts) while staying readable by guests.
 */
async function optionalAuth(req, res, next) {
    if (!req.headers.authorization?.startsWith('Bearer '))
        return next();
    const passthrough = {
        status: () => ({
            json: () => {
                req.user = undefined;
                next();
            },
        }),
    };
    return requireAuth(req, passthrough, next);
}
function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: 'Mungon autentifikimi' });
        }
        if (!roles.some((role) => req.user.roles.includes(role))) {
            return res.status(403).json({ message: 'Nuk ke leje për këtë veprim' });
        }
        next();
    };
}
//# sourceMappingURL=auth.js.map