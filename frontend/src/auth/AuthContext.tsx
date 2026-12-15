import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { toast } from '@heroui/react'
import i18n from '../i18n'
import {
  changePassword as changePasswordRequest,
  API_BASE_URL,
  discardUnverifiedAccount,
  fetchMe,
  loginUser,
  loginWithAppleToken,
  loginWithGoogleToken,
  registerUser,
  setActiveContext as setActiveContextRequest,
  updateProfile as updateProfileRequest,
  uploadProfilePhoto as uploadProfilePhotoRequest,
  type AuthUser,
  type DashboardContext,
  type EmailVerificationStart,
  type ProfileUpdatePayload,
} from '../api/auth'

type AuthContextValue = {
  /** The signed-in, email-verified account. Null while a sign-up verification is pending. */
  user: AuthUser | null
  /** A signed-in account that still has to confirm its email (the server rejects it everywhere else). */
  pendingVerification: AuthUser | null
  loading: boolean
  login: (email: string, password: string) => Promise<AuthUser>
  loginWithGoogle: () => Promise<boolean>
  loginWithApple: () => Promise<boolean>
  register: (
    firstName: string,
    lastName: string,
    email: string,
    password: string,
  ) => Promise<EmailVerificationStart | undefined>
  /** Stores the account returned by a successful code verification. */
  completeEmailVerification: (verified: AuthUser) => void
  /** Deletes the unverified sign-up and signs out, so the person can register with another address. */
  discardPendingRegistration: () => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  updateProfile: (payload: ProfileUpdatePayload) => Promise<AuthUser>
  uploadProfilePhoto: (file: File) => Promise<AuthUser>
  switchContext: (context: DashboardContext) => Promise<AuthUser>
  refreshUser: () => Promise<AuthUser>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

type AppleTokenResponse = {
  firstName?: string
  lastName?: string
  fullName?: string
  displayName?: string
  rawUserInfo?: string
}

/**
 * The name Apple shared on this sign-in, if any. Apple sends it only the first time a person
 * allows the app (they may edit it, but cannot hide it), and Firebase keeps it only in the raw sign-in response.
 */
function appleSharedName(credential: unknown): { firstName?: string; lastName?: string } | undefined {
  const response = (credential as { _tokenResponse?: AppleTokenResponse })._tokenResponse
  if (!response) return undefined
  let firstName = response.firstName?.trim() || ''
  let lastName = response.lastName?.trim() || ''
  if (!firstName && !lastName && response.rawUserInfo) {
    try {
      const raw = JSON.parse(response.rawUserInfo) as { name?: { firstName?: string; lastName?: string } }
      firstName = raw.name?.firstName?.trim() || ''
      lastName = raw.name?.lastName?.trim() || ''
    } catch {
      // Not JSON: no name to read.
    }
  }
  if (!firstName && !lastName) {
    const full = (response.fullName || response.displayName || '').trim()
    if (full) [firstName, lastName] = [full.split(/\s+/)[0], full.split(/\s+/).slice(1).join(' ')]
  }
  if (!firstName && !lastName) return undefined
  return { firstName: firstName || undefined, lastName: lastName || undefined }
}

const USER_CACHE_KEY = 'authUser'
const ME_TIMEOUT_MS = 8000

/** Seconds-since-epoch expiry of a JWT, or null if it can't be read. */
function tokenExpiry(token: string): number | null {
  const payload = token.split('.')[1]
  if (!payload) return null
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=')
    const { exp } = JSON.parse(atob(base64)) as { exp?: number }
    return typeof exp === 'number' ? exp : null
  } catch {
    return null
  }
}

function isTokenExpired(token: string) {
  const exp = tokenExpiry(token)
  return exp !== null && exp * 1000 <= Date.now()
}

function readCachedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY)
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

function clearSession() {
  localStorage.removeItem('token')
  localStorage.removeItem(USER_CACHE_KEY)
}

/** Resolve the initial session synchronously so the nav never waits on the network. */
function initialSession(): { user: AuthUser | null; loading: boolean } {
  const token = localStorage.getItem('token')
  if (!token || isTokenExpired(token)) {
    if (token) clearSession()
    return { user: null, loading: false }
  }
  const cached = readCachedUser()
  // With a cached profile we render immediately and revalidate in the background.
  return { user: cached, loading: !cached }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(initialSession)
  const [session, setUserState] = useState<AuthUser | null>(initial.user)
  const user = session && session.emailVerified !== false ? session : null
  const pendingVerification = session && session.emailVerified === false ? session : null
  const [loading, setLoading] = useState(initial.loading)

  const setUser = useCallback((next: AuthUser | null) => {
    setUserState(next)
    if (next) localStorage.setItem(USER_CACHE_KEY, JSON.stringify(next))
    else localStorage.removeItem(USER_CACHE_KEY)
  }, [])

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) {
      // Wake the API early so the first login/register request isn't slowed by a cold start.
      fetch(`${API_BASE_URL}/api/health`).catch(() => {})
      return
    }

    let cancelled = false
    // Don't keep the UI blocked if the API is slow (e.g. a cold-starting server).
    const timer = window.setTimeout(() => {
      if (!cancelled) setLoading(false)
    }, ME_TIMEOUT_MS)

    fetchMe()
      .then((me) => {
        if (!cancelled) setUser(me)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const status = (err as { response?: { status?: number } })?.response?.status
        // Only an explicit auth rejection ends the session; network errors keep it.
        if (status === 401 || status === 403) {
          clearSession()
          setUserState(null)
        }
      })
      .finally(() => {
        window.clearTimeout(timer)
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [setUser])

  const login = useCallback(async (email: string, password: string) => {
    const data = await loginUser({ email, password })
    localStorage.setItem('token', data.token)
    setUser(data.user)
    return data.user
  }, [setUser])

  const loginWithProvider = useCallback(async (provider: 'google' | 'apple') => {
    const [{ FirebaseError }, { signInWithPopup, updateProfile }, firebase] = await Promise.all([
      import('firebase/app'), import('firebase/auth'), import('../firebase'),
    ])
    if (!firebase.isFirebaseConfigured()) {
      throw new Error(i18n.t(`system.${provider}.notConfigured`))
    }
    try {
      const authProvider = provider === 'apple' ? firebase.appleProvider : firebase.googleProvider
      const credential = await signInWithPopup(firebase.firebaseAuth(), authProvider)
      const appleName = provider === 'apple' ? appleSharedName(credential) : undefined
      if (appleName && !credential.user.displayName) {
        // Apple shares the person's name only on the first sign-in, and Firebase does not save it on the account.
        const fullName = [appleName.firstName, appleName.lastName].filter(Boolean).join(' ')
        await updateProfile(credential.user, { displayName: fullName }).catch(() => undefined)
      }
      const idToken = await credential.user.getIdToken()
      const data = provider === 'apple'
        ? await loginWithAppleToken(idToken, appleName)
        : await loginWithGoogleToken(idToken)
      localStorage.setItem('token', data.token)
      setUser(data.user)
      return true
    } catch (err) {
      if (err instanceof FirebaseError) {
        const message = firebase.mapFirebaseClientError(err.code, provider)
        if (!message) return false
        throw new Error(message)
      }
      throw err
    }
  }, [setUser])

  const loginWithGoogle = useCallback(() => loginWithProvider('google'), [loginWithProvider])
  const loginWithApple = useCallback(() => loginWithProvider('apple'), [loginWithProvider])

  const register = useCallback(
    async (firstName: string, lastName: string, email: string, password: string) => {
      const data = await registerUser({ firstName, lastName, email, password, locale: i18n.language })
      localStorage.setItem('token', data.token)
      setUser(data.user)
      return data.emailVerification
    },
    [setUser],
  )

  const completeEmailVerification = useCallback((verified: AuthUser) => {
    setUser({ ...verified, emailVerified: true })
  }, [setUser])

  const discardPendingRegistration = useCallback(async () => {
    await discardUnverifiedAccount()
    clearSession()
    setUserState(null)
  }, [])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const data = await changePasswordRequest({ currentPassword, newPassword })
    localStorage.setItem('token', data.token)
  }, [setUser])

  const updateProfile = useCallback(async (payload: ProfileUpdatePayload) => {
    const next = await updateProfileRequest(payload)
    setUser(next)
    return next
  }, [setUser])

  const uploadProfilePhoto = useCallback(async (file: File) => {
    const next = await uploadProfilePhotoRequest(file)
    setUser(next)
    return next
  }, [setUser])

  const refreshUser = useCallback(async () => {
    const next = await fetchMe()
    setUser(next)
    return next
  }, [setUser])

  const switchContext = useCallback(async (context: DashboardContext) => {
    const next = await setActiveContextRequest(context)
    setUser(next)
    return next
  }, [setUser])

  const logout = useCallback(() => {
    clearSession()
    setUserState(null)
    toast.info(i18n.t('system.loggedOut'))
  }, [])

  const value = useMemo(
    () => ({
      user,
      pendingVerification,
      loading,
      login,
      loginWithGoogle,
      loginWithApple,
      register,
      completeEmailVerification,
      discardPendingRegistration,
      changePassword,
      updateProfile,
      uploadProfilePhoto,
      switchContext,
      refreshUser,
      logout,
    }),
    [
      user,
      pendingVerification,
      loading,
      login,
      loginWithGoogle,
      loginWithApple,
      register,
      completeEmailVerification,
      discardPendingRegistration,
      changePassword,
      updateProfile,
      uploadProfilePhoto,
      switchContext,
      refreshUser,
      logout,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
