import axios from 'axios'
import { postPhotoUpload } from './media'

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

const api = axios.create({
  baseURL: API_BASE_URL,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export type UserRole = 'user' | 'provider' | 'company' | 'admin'
export type DashboardContext = 'user' | 'provider' | 'company'

export type AuthUser = {
  uid: string
  email: string
  phone?: string
  name: string
  firstName?: string
  lastName?: string
  role: UserRole
  roles?: UserRole[]
  activeContext?: DashboardContext
  requestedRole?: UserRole
  headline?: string
  bio?: string
  location?: string
  savedLocation?: { countryId: string; cityId: string }
  skills?: string[]
  languages?: string[]
  profilePhoto?: string
  socialLinks?: import('./socialLinks').SocialLinks
  privacy?: { profileVisibility: 'public' | 'private'; marketingConsent: boolean }
  /** False while the sign-up email verification is pending; absent on older cached sessions (= verified). */
  emailVerified?: boolean
}

export type ProfileUpdatePayload = {
  firstName?: string
  lastName?: string
  phone?: string | null
  headline?: string
  bio?: string
  location?: string
  skills?: string[]
  languages?: string[]
  savedLocation?: { countryId: string; cityId: string } | null
  socialLinks?: import('./socialLinks').SocialLinks | null
  marketingConsent?: boolean
}

type AuthResponse = {
  token: string
  user: AuthUser
}

export type EmailVerificationStart = {
  required: true
  sent: boolean
  deliveryFailed?: boolean
  resendAvailableInSeconds: number
}

export type RegisterResponse = AuthResponse & { emailVerification?: EmailVerificationStart }

export type EmailVerificationStatus = {
  emailVerified: boolean
  email: string
  hasActiveCode?: boolean
  expiresAt?: string | null
  resendAvailableInSeconds?: number
}

/** Machine-readable codes the backend returns from the verification endpoints. */
export type EmailVerificationErrorCode =
  | 'EMAIL_NOT_VERIFIED'
  | 'EMAIL_ALREADY_VERIFIED'
  | 'OTP_FORMAT'
  | 'OTP_INVALID'
  | 'OTP_EXPIRED'
  | 'OTP_TOO_MANY_ATTEMPTS'
  | 'RESEND_COOLDOWN'
  | 'SEND_LIMIT'
  | 'EMAIL_DELIVERY_FAILED'
  | 'RATE_LIMITED'
  | 'VERIFICATION_UNAVAILABLE'

export { mediaUrl } from './media'

export async function registerUser(payload: {
  firstName: string
  lastName: string
  email: string
  password: string
  /** UI language, used for the verification email. */
  locale?: string
}) {
  const { data } = await api.post<RegisterResponse>('/api/auth/register', payload)
  return data
}

export async function fetchEmailVerificationStatus() {
  const { data } = await api.get<EmailVerificationStatus>('/api/auth/email-verification/status')
  return data
}

export async function sendEmailVerificationCode(locale?: string) {
  const { data } = await api.post<{ sent: true; expiresAt: string; resendAvailableInSeconds: number }>(
    '/api/auth/email-verification/send',
    { locale },
  )
  return data
}

export async function confirmEmailVerificationCode(code: string) {
  const { data } = await api.post<{ user: AuthUser }>('/api/auth/email-verification/verify', { code })
  return data.user
}

/** Discards an unverified sign-up so the person can register again with a different address. */
export async function discardUnverifiedAccount() {
  await api.delete('/api/auth/email-verification/account')
}

export async function loginUser(payload: { email: string; password: string }) {
  const { data } = await api.post<AuthResponse>('/api/auth/login', payload)
  return data
}

export async function loginWithGoogleToken(idToken: string) {
  const { data } = await api.post<AuthResponse>('/api/auth/google', { idToken })
  return data
}

export async function loginWithAppleToken(idToken: string, name?: { firstName?: string; lastName?: string }) {
  const { data } = await api.post<AuthResponse>('/api/auth/apple', { idToken, ...name })
  return data
}

export async function fetchMe() {
  const { data } = await api.get<{ user: AuthUser }>('/api/auth/me')
  return data.user
}

export async function updateProfile(payload: ProfileUpdatePayload) {
  const { data } = await api.patch<{ user: AuthUser }>('/api/auth/me', payload)
  return data.user
}

export async function uploadProfilePhoto(file: File) {
  const data = await postPhotoUpload<{ user: AuthUser }>(api, '/api/auth/me/photo', file)
  return data.user
}

export async function changePassword(payload: {
  currentPassword: string
  newPassword: string
}) {
  const { data } = await api.post<{ message: string; token: string }>(
    '/api/auth/change-password',
    payload,
  )
  return data
}

export async function requestRoleChange(role: 'provider' | 'company') {
  const { data } = await api.post<{ user: AuthUser }>('/api/auth/request-role', { role })
  return data.user
}

export async function setActiveContext(context: DashboardContext) {
  const { data } = await api.patch<{ user: AuthUser }>('/api/auth/me/context', { context })
  return data.user
}

export default api
