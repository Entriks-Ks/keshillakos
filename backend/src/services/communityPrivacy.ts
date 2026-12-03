import type { AuthUser } from '../middleware/auth'

export const ANONYMOUS_AUTHOR_NAME = 'Anonim'

type Authored = {
  authorUid: string
  authorName: string
  authorRole: string
  authorPhoto?: string
  anonymous?: boolean
}

export type PublicAuthored<T> = Omit<T, 'authorUid'> & {
  authorUid: string
  anonymous: boolean
  /** True when the requester wrote this item; lets the client show owner actions without knowing the author. */
  isMine: boolean
}

export function isCommunityAdmin(user?: AuthUser) {
  return !!user && (user.roles?.includes('admin') || user.role === 'admin')
}

/**
 * Only regular members may stay anonymous. Experts and companies answer as themselves, since their name and profile
 * are what make an answer trustworthy.
 */
export function canPostAnonymously(user: AuthUser) {
  const context = user.activeContext || user.role || 'user'
  return context === 'user'
}

/**
 * Strips identifying fields from anonymous posts/comments for everyone except admins (who need them for moderation).
 * Accepts a mongoose document or a lean object.
 */
export function toPublicAuthored<T extends Authored>(
  item: T | { toObject(): T },
  viewer?: AuthUser,
): PublicAuthored<T> {
  const raw: T = typeof (item as { toObject?: unknown }).toObject === 'function' ? (item as { toObject(): T }).toObject() : (item as T)
  const anonymous = !!raw.anonymous
  const isMine = !!viewer && viewer.uid === raw.authorUid
  if (!anonymous || isCommunityAdmin(viewer)) return { ...raw, anonymous, isMine }
  return {
    ...raw,
    anonymous,
    isMine,
    authorUid: '',
    authorName: ANONYMOUS_AUTHOR_NAME,
    authorRole: 'user',
    authorPhoto: '',
  }
}
