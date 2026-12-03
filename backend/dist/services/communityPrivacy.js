"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ANONYMOUS_AUTHOR_NAME = void 0;
exports.isCommunityAdmin = isCommunityAdmin;
exports.canPostAnonymously = canPostAnonymously;
exports.toPublicAuthored = toPublicAuthored;
exports.ANONYMOUS_AUTHOR_NAME = 'Anonim';
function isCommunityAdmin(user) {
    return !!user && (user.roles?.includes('admin') || user.role === 'admin');
}
/**
 * Only regular members may stay anonymous. Experts and companies answer as themselves, since their name and profile
 * are what make an answer trustworthy.
 */
function canPostAnonymously(user) {
    const context = user.activeContext || user.role || 'user';
    return context === 'user';
}
/**
 * Strips identifying fields from anonymous posts/comments for everyone except admins (who need them for moderation).
 * Accepts a mongoose document or a lean object.
 */
function toPublicAuthored(item, viewer) {
    const raw = typeof item.toObject === 'function' ? item.toObject() : item;
    const anonymous = !!raw.anonymous;
    const isMine = !!viewer && viewer.uid === raw.authorUid;
    if (!anonymous || isCommunityAdmin(viewer))
        return { ...raw, anonymous, isMine };
    return {
        ...raw,
        anonymous,
        isMine,
        authorUid: '',
        authorName: exports.ANONYMOUS_AUTHOR_NAME,
        authorRole: 'user',
        authorPhoto: '',
    };
}
//# sourceMappingURL=communityPrivacy.js.map