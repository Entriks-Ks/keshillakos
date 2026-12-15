import { randomUUID } from 'node:crypto'
import { Router, type Request, type Response } from 'express'
import { Types } from 'mongoose'
import { z } from 'zod'
import { requireAuth, requireAuthAllowUnverified } from '../middleware/auth'
import { clientIp, rateLimit } from '../middleware/rateLimit'
import { User } from '../models/User'
import {
  EmailVerificationError,
  RESEND_COOLDOWN_MS,
  invalidateVerificationCode,
  issueVerificationCode,
  markEmailVerified,
  verificationStatus,
  verifyEmailCode,
} from '../services/emailVerificationService'
import { toEmailLocale, type EmailLocale } from '../services/emailTemplates/verificationCodeEmail'
import {
  FirebaseAuthError,
  firebaseChangePassword,
  firebaseDeleteAccount,
  firebaseSignIn,
  firebaseSignUp,
  firebaseUpdateDisplayName,
  firebaseVerifyIdToken,
} from '../services/firebaseAuth'
import { describeError } from '../services/safeErrorLog'
import {
  deleteUpload,
  imageUpload,
  storeUploadedFile,
  withImageUpload,
} from '../services/mediaService'
import {
  findUserByUid,
  ownDescriptionLimit,
  requestRoleChange,
  setActiveContext,
  updateOwnProfile,
  updateProfilePhoto,
  upsertUser,
} from '../services/userService'
import { getProfileCompletion, parseProfileType } from '../services/profileCompletionService'

const router = Router()
const savedLocationInput = z.object({
  countryId: z.string().refine(Types.ObjectId.isValid, 'Invalid country ID'),
  cityId: z.string().refine(Types.ObjectId.isValid, 'Invalid city ID'),
}).nullable()

function publicUser(user: {
  uid: string
  email: string
  name: string
  role: string
  roles?: string[]
  activeContext?: string
  requestedRole?: string
  firstName?: string
  lastName?: string
  phone?: string
  locale?: string
  country?: string
  city?: string
  verification?: import('../models/User').UserDoc['verification']
  privacy?: import('../models/User').UserDoc['privacy']
  accountStatus?: import('../models/User').UserDoc['accountStatus']
  emailVerified?: boolean
  headline?: string
  bio?: string
  location?: string
  savedLocation?: import('../services/userService').SavedLocation
  skills?: string[]
  languages?: string[]
  languageSkills?: import('../models/profileDetails').LanguageSkill[]
  workExperience?: import('../models/providerCareer').WorkExperienceEntry[]
  profilePhoto?: string
  socialLinks?: import('../models/socialLinks').SocialLinks
}) {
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
  }
}

const HOUR_MS = 60 * 60 * 1000
const TEN_MINUTES_MS = 10 * 60 * 1000

// Registration sends email, so it is limited per client IP; the verification endpoints are limited per IP and per
// account on top of the per-code attempt and per-email send limits enforced in emailVerificationService.
const registerIpLimit = rateLimit({ name: 'register-ip', windowMs: HOUR_MS, max: 20, key: clientIp })
const verifyIpLimit = rateLimit({ name: 'otp-verify-ip', windowMs: TEN_MINUTES_MS, max: 30, key: clientIp })
const verifyAccountLimit = rateLimit({ name: 'otp-verify-uid', windowMs: TEN_MINUTES_MS, max: 15, key: (req) => req.user?.uid })
const sendIpLimit = rateLimit({ name: 'otp-send-ip', windowMs: TEN_MINUTES_MS, max: 10, key: clientIp })
const sendAccountLimit = rateLimit({ name: 'otp-send-uid', windowMs: TEN_MINUTES_MS, max: 6, key: (req) => req.user?.uid })
const discardIpLimit = rateLimit({ name: 'otp-discard-ip', windowMs: HOUR_MS, max: 10, key: clientIp })

function requestLocale(req: Request, fallback?: string): EmailLocale {
  const fromHeader = req.headers['accept-language']?.split(',')[0]
  return toEmailLocale(req.body?.locale) ?? toEmailLocale(fallback) ?? toEmailLocale(fromHeader) ?? 'sq'
}

function bearerToken(req: Request) {
  const header = req.headers.authorization
  return header?.startsWith('Bearer ') ? header.slice(7).trim() : ''
}

function sendVerificationError(req: Request, res: Response, err: unknown) {
  if (err instanceof EmailVerificationError) {
    if (err.status >= 500) console.error(`[email-verification] ${req.method} ${req.originalUrl} -> ${err.status} ${err.code}`)
    if (err.retryAfterSeconds !== undefined) res.setHeader('Retry-After', String(err.retryAfterSeconds))
    return res.status(err.status).json(err.toJSON())
  }
  // `ref` ties the client's error to this log line. The log carries the error type, message and stack frames
  // (redacted), never the request body, the code or the user's email.
  const ref = randomUUID().slice(0, 8)
  console.error(`[email-verification] ${req.method} ${req.originalUrl} failed (ref ${ref}): ${describeError(err)}`)
  return res.status(500).json({ message: 'Server error', ref })
}

export type EmailVerificationStart = {
  required: true
  sent: boolean
  deliveryFailed?: boolean
  resendAvailableInSeconds: number
}

/** Sends the first code after sign-up. Never throws: the account exists either way and the screen can resend. */
async function startEmailVerification(user: { uid: string; email: string }, locale: EmailLocale): Promise<EmailVerificationStart> {
  try {
    await issueVerificationCode({ uid: user.uid, email: user.email, locale })
    return { required: true, sent: true, resendAvailableInSeconds: Math.ceil(RESEND_COOLDOWN_MS / 1000) }
  } catch (err) {
    if (err instanceof EmailVerificationError && (err.code === 'RESEND_COOLDOWN' || err.code === 'SEND_LIMIT')) {
      return { required: true, sent: false, resendAvailableInSeconds: err.retryAfterSeconds ?? 0 }
    }
    if (!(err instanceof EmailVerificationError)) {
      console.error(`[email-verification] could not issue the sign-up code: ${describeError(err)}`)
    }
    return { required: true, sent: false, deliveryFailed: true, resendAvailableInSeconds: 0 }
  }
}

/**
 * A retried sign-up for an email whose account is still unverified resumes that account instead of failing or
 * creating a duplicate — but only when the password matches, so it reveals nothing to someone else.
 */
async function resumePendingRegistration(input: { email: string; password: string; name: string; firstName: string; lastName: string }) {
  let auth: Awaited<ReturnType<typeof firebaseSignIn>>
  try {
    auth = await firebaseSignIn(input.email, input.password)
  } catch {
    return null
  }
  const existing = await findUserByUid(auth.localId)
  if (existing?.emailVerified) return null
  const user = await upsertUser({
    uid: auth.localId,
    email: auth.email,
    name: input.name,
    firstName: input.firstName,
    lastName: input.lastName,
    grantedRoles: existing ? undefined : ['user'],
    updateName: true,
    pendingEmailVerification: true,
  })
  return { auth, user }
}

router.post('/register', registerIpLimit, async (req, res) => {
  try {
    const { email, password, firstName, lastName } = req.body as {
      email?: string
      password?: string
      firstName?: string
      lastName?: string
    }

    if (!email?.trim() || !password || !firstName?.trim() || !lastName?.trim()) {
      return res.status(400).json({ message: 'Emri, mbiemri, email dhe fjalëkalimi janë të detyrueshme' })
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Fjalëkalimi duhet të ketë të paktën 6 karaktere' })
    }

    const givenName = firstName.trim()
    const familyName = lastName.trim()
    const name = `${givenName} ${familyName}`
    if (givenName.length > 80 || familyName.length > 80 || name.length > 160) {
      return res.status(400).json({ message: 'Emri ose mbiemri është shumë i gjatë' })
    }

    const locale = requestLocale(req)
    let auth: Awaited<ReturnType<typeof firebaseSignUp>>
    try {
      auth = await firebaseSignUp(email.trim(), password, name)
    } catch (err) {
      if (err instanceof FirebaseAuthError && err.firebaseCode === 'EMAIL_EXISTS') {
        const resumed = await resumePendingRegistration({ email: email.trim(), password, name, firstName: givenName, lastName: familyName })
        if (resumed) {
          const emailVerification = await startEmailVerification(resumed.user, locale)
          return res.status(200).json({ token: resumed.auth.idToken, user: publicUser(resumed.user), emailVerification })
        }
      }
      throw err
    }

    const user = await upsertUser({
      uid: auth.localId,
      email: auth.email,
      name,
      firstName: givenName,
      lastName: familyName,
      grantedRoles: ['user'],
      updateName: true,
      pendingEmailVerification: true,
    })
    const emailVerification = await startEmailVerification(user, locale)

    return res.status(201).json({
      token: auth.idToken,
      user: publicUser(user),
      emailVerification,
    })
  } catch (err) {
    return res.status(400).json({
      message: err instanceof Error ? err.message : 'Regjistrimi dështoi',
    })
  }
})

router.get('/email-verification/status', requireAuthAllowUnverified, async (req, res) => {
  try {
    if (req.user!.emailVerified) return res.json({ emailVerified: true, email: req.user!.email })
    const status = await verificationStatus({ uid: req.user!.uid, email: req.user!.email })
    return res.json({ emailVerified: false, email: req.user!.email, ...status })
  } catch (err) {
    return sendVerificationError(req, res, err)
  }
})

router.post('/email-verification/send', sendIpLimit, requireAuthAllowUnverified, sendAccountLimit, async (req, res) => {
  try {
    if (req.user!.emailVerified) throw new EmailVerificationError('EMAIL_ALREADY_VERIFIED')
    if (!req.user!.email) return res.status(400).json({ message: 'Mungon email i llogarisë' })
    // A Firebase identity that never got an account record (interrupted sign-up) gets a pending one here.
    await upsertUser({ uid: req.user!.uid, email: req.user!.email, name: req.user!.name, pendingEmailVerification: true })
    const issued = await issueVerificationCode({ uid: req.user!.uid, email: req.user!.email, locale: requestLocale(req, req.user!.locale) })
    return res.json({
      sent: true,
      expiresAt: issued.expiresAt.toISOString(),
      resendAvailableInSeconds: Math.ceil(RESEND_COOLDOWN_MS / 1000),
    })
  } catch (err) {
    return sendVerificationError(req, res, err)
  }
})

router.post('/email-verification/verify', verifyIpLimit, requireAuthAllowUnverified, verifyAccountLimit, async (req, res) => {
  try {
    if (req.user!.emailVerified) throw new EmailVerificationError('EMAIL_ALREADY_VERIFIED')
    await verifyEmailCode({ uid: req.user!.uid, email: req.user!.email, code: req.body?.code })
    const user = await findUserByUid(req.user!.uid)
    if (!user) return res.status(404).json({ message: 'Llogaria nuk u gjet' })
    return res.json({ user: publicUser(user) })
  } catch (err) {
    return sendVerificationError(req, res, err)
  }
})

/**
 * "Use a different email": discards the unverified sign-up (Firebase identity, account record and active code) so the
 * person can register again with the right address. Verified accounts can never be removed through this endpoint.
 */
router.delete('/email-verification/account', discardIpLimit, requireAuthAllowUnverified, async (req, res) => {
  try {
    if (req.user!.emailVerified) throw new EmailVerificationError('EMAIL_ALREADY_VERIFIED')
    await firebaseDeleteAccount(bearerToken(req))
    await User.deleteOne({ uid: req.user!.uid, emailVerificationStatus: 'pending' })
    await invalidateVerificationCode(req.user!.email)
    return res.status(204).end()
  } catch (err) {
    if (err instanceof FirebaseAuthError) return res.status(400).json({ message: err.message })
    return sendVerificationError(req, res, err)
  }
})

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string }

    if (!email?.trim() || !password) {
      return res.status(400).json({ message: 'Email dhe fjalëkalimi janë të detyrueshme' })
    }

    const auth = await firebaseSignIn(email.trim(), password)
    const existing = await findUserByUid(auth.localId)
    const user = await upsertUser({
      uid: auth.localId,
      email: auth.email,
      name: existing?.name || auth.displayName || email.split('@')[0] || 'User',
      updateName: !existing,
      // A password identity without an account record (interrupted sign-up) has never proven its email.
      pendingEmailVerification: !existing,
    })

    return res.json({
      token: auth.idToken,
      user: publicUser(user),
    })
  } catch (err) {
    return res.status(401).json({
      message: err instanceof Error ? err.message : 'Hyrja dështoi',
    })
  }
})

type SocialProvider = 'google' | 'apple'

const SOCIAL_MESSAGES: Record<SocialProvider, { tokenMissing: string; noEmail: string; failed: string }> = {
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
}

function cleanNamePart(value: unknown) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 80) : ''
}

/** The name an account gets when its provider shares none: never the random part of an Apple relay address. */
function fallbackName(email: string) {
  if (email.toLowerCase().endsWith('@privaterelay.appleid.com')) return 'Përdorues'
  return email.split('@')[0] || 'User'
}

/** Signs in with a Firebase ID token issued after a Google or Apple popup sign-in. */
function socialLogin(provider: SocialProvider) {
  const messages = SOCIAL_MESSAGES[provider]
  return async (req: Request, res: Response) => {
    try {
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : ''
      if (!idToken) {
        return res.status(400).json({ message: messages.tokenMissing })
      }

      const firebaseUser = await firebaseVerifyIdToken(idToken)
      if (!firebaseUser.email) {
        return res.status(400).json({ message: messages.noEmail })
      }

      // Apple shares the name only on the first sign-in, and only with the browser, which passes it on here.
      const sentFirstName = cleanNamePart(req.body?.firstName)
      const sentLastName = cleanNamePart(req.body?.lastName)
      const sharedName = firebaseUser.displayName?.trim() || [sentFirstName, sentLastName].filter(Boolean).join(' ')

      const existing = await findUserByUid(firebaseUser.localId)
      const fallback = fallbackName(firebaseUser.email)
      const displayName = sharedName || fallback
      const [splitFirst, ...rest] = displayName.split(/\s+/)
      const firstName = sentFirstName && !firebaseUser.displayName ? sentFirstName : splitFirst
      const lastName = sentLastName && !firebaseUser.displayName ? sentLastName : rest.join(' ')
      // An account that only ever got a placeholder name takes the real one once the provider shares it.
      const hasPlaceholderName = Boolean(existing) && (!existing!.name
        || existing!.name === fallback
        || existing!.name === firebaseUser.email.split('@')[0])
      const takeSharedName = !existing || (hasPlaceholderName && Boolean(sharedName))
      const user = await upsertUser({
        uid: firebaseUser.localId,
        email: firebaseUser.email,
        name: takeSharedName ? displayName : existing!.name,
        firstName: takeSharedName ? firstName : existing?.firstName || firstName,
        lastName: takeSharedName ? lastName || undefined : existing?.lastName || lastName || undefined,
        updateName: takeSharedName,
        pendingEmailVerification: firebaseUser.emailVerified !== true,
      })

      // Google and Apple prove ownership of the address, which also completes a pending sign-up for the same email.
      if (!user.emailVerified && firebaseUser.emailVerified === true) {
        await markEmailVerified(user.uid)
        user.emailVerified = true
      }

      return res.json({
        token: idToken,
        user: publicUser(user),
      })
    } catch (err) {
      return res.status(401).json({
        message: err instanceof Error ? err.message : messages.failed,
      })
    }
  }
}

router.post('/google', socialLogin('google'))
router.post('/apple', socialLogin('apple'))

router.post('/change-password', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string
      newPassword?: string
    }

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        message: 'Fjalëkalimi aktual dhe ai i ri janë të detyrueshme',
      })
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        message: 'Fjalëkalimi i ri duhet të ketë të paktën 6 karaktere',
      })
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        message: 'Fjalëkalimi i ri duhet të jetë i ndryshëm nga ai aktual',
      })
    }

    const email = req.user!.email
    if (!email) {
      return res.status(400).json({ message: 'Mungon email i llogarisë' })
    }

    const signedIn = await firebaseSignIn(email, currentPassword)
    if (signedIn.localId !== req.user!.uid) {
      return res.status(403).json({ message: 'Nuk lejohet ndryshimi i fjalëkalimit' })
    }

    const updated = await firebaseChangePassword(signedIn.idToken, newPassword)

    return res.json({
      message: 'Fjalëkalimi u ndryshua me sukses',
      token: updated.idToken,
    })
  } catch (err) {
    return res.status(400).json({
      message: err instanceof Error ? err.message : 'Ndryshimi i fjalëkalimit dështoi',
    })
  }
})

router.patch('/me', requireAuth, async (req, res) => {
  try {
    const { firstName, lastName, phone, locale, country, city, profileVisibility, marketingConsent, savedLocation, location, headline, bio, skills, languages, languageSkills, workExperience, socialLinks } = req.body as {
      firstName?: string
      lastName?: string
      phone?: string | null
      locale?: string
      country?: string
      city?: string
      profileVisibility?: 'public' | 'private'
      marketingConsent?: boolean
      savedLocation?: unknown
      location?: unknown
      headline?: string
      bio?: string
      skills?: string[]
      languages?: string[]
      languageSkills?: import('../models/profileDetails').LanguageSkill[]
      workExperience?: import('../models/providerCareer').WorkExperienceEntry[]
      socialLinks?: Record<string, string | undefined> | null
    }

    // Legacy profile clients still send a free-text `location`; only an object updates the saved selection.
    const locationInput = savedLocation !== undefined ? savedLocation : location && typeof location === 'object' ? location : undefined
    const parsedLocation = locationInput === undefined ? undefined : savedLocationInput.parse(locationInput)

    const user = await updateOwnProfile(req.user!.uid, {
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
    })

    if (user.name !== req.user!.name) {
      const header = req.headers.authorization
      const idToken = header?.startsWith('Bearer ') ? header.slice(7).trim() : ''
      if (idToken) {
        try {
          await firebaseUpdateDisplayName(idToken, user.name)
        } catch {
          // Mongo is source of truth; Firebase displayName sync is best-effort
        }
      }
    }

    return res.json({ user: publicUser(user) })
  } catch (err) {
    return res.status(400).json({
      message: err instanceof Error ? err.message : 'Përditësimi i profilit dështoi',
    })
  }
})

router.post('/me/photo', requireAuth, withImageUpload(imageUpload), async (req, res) => {
  let profilePhoto: string | undefined
  try {
    profilePhoto = await storeUploadedFile(req, 'profiles', req.user!.uid, 'Zgjidh një foto për profilin')
    const user = await updateProfilePhoto(req.user!.uid, profilePhoto)
    return res.json({ user: publicUser(user) })
  } catch (error) {
    await deleteUpload(profilePhoto)
    return res.status(400).json({
      message: error instanceof Error ? error.message : 'Ngarkimi i fotos dështoi',
    })
  }
})

router.post('/request-role', requireAuth, async (req, res) => {
  try {
    const role = req.body?.role as string | undefined
    if (role !== 'provider' && role !== 'company') {
      return res.status(400).json({ message: 'Mund të kërkosh vetëm rolin ofrues ose kompani' })
    }
    const user = await requestRoleChange(req.user!.uid, role)
    return res.json({ user: publicUser(user) })
  } catch (err) {
    return res.status(400).json({
      message: err instanceof Error ? err.message : 'Kërkesa për rol dështoi',
    })
  }
})

router.patch('/me/context', requireAuth, async (req, res) => {
  try {
    const context = req.body?.context as string | undefined
    if (context !== 'user' && context !== 'provider' && context !== 'company') {
      return res.status(400).json({ message: 'Konteksti nuk është i vlefshëm' })
    }
    const user = await setActiveContext(req.user!.uid, context)
    return res.json({ user: publicUser(user) })
  } catch (err) {
    return res.status(400).json({
      message: err instanceof Error ? err.message : 'Ndryshimi i kontekstit dështoi',
    })
  }
})

router.get('/me', requireAuthAllowUnverified, async (req, res) => {
  try {
    const description = await ownDescriptionLimit(req.user!)
    return res.json({ user: { ...req.user, profileEditLimits: { description } } })
  } catch { return res.status(500).json({ message: 'profileDetails.loadError' }) }
})

router.get('/me/profile-completion', requireAuth, async (req, res) => {
  try {
    const profileType = parseProfileType(req.query.type)
    const completion = await getProfileCompletion(req.user!.uid, profileType)
    return res.json({ completion })
  } catch (err) {
    return res.status(400).json({
      message: err instanceof Error ? err.message : 'Kompletimi i profilit nuk u ngarkua',
    })
  }
})

export default router
