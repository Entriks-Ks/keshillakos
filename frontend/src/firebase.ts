import { getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { GoogleAuthProvider, OAuthProvider, getAuth, type Auth } from 'firebase/auth'
import i18n from './i18n'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
}

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId)
}

let auth: Auth | undefined

function firebaseApp(): FirebaseApp {
  const existing = getApps()[0]
  if (existing) return existing
  if (!firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId) {
    throw new Error(i18n.t('system.google.firebaseNotConfigured'))
  }
  return initializeApp({
    apiKey: firebaseConfig.apiKey,
    authDomain: firebaseConfig.authDomain,
    projectId: firebaseConfig.projectId,
    messagingSenderId: firebaseConfig.messagingSenderId,
    appId: firebaseConfig.appId,
  })
}

export function firebaseAuth() {
  auth ??= getAuth(firebaseApp())
  return auth
}

export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

export const appleProvider = new OAuthProvider('apple.com')
appleProvider.addScope('email')
appleProvider.addScope('name')

export type SocialProvider = 'google' | 'apple'

export function mapFirebaseClientError(code: string, provider: SocialProvider = 'google') {
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return ''
    case 'auth/popup-blocked':
      return i18n.t(`system.${provider}.popupBlocked`)
    case 'auth/unauthorized-domain':
      return i18n.t(`system.${provider}.unauthorizedDomain`, { domain: window.location.hostname })
    case 'auth/account-exists-with-different-credential':
      return i18n.t(`system.${provider}.accountExists`)
    case 'auth/operation-not-allowed':
    case 'auth/invalid-credential':
      return i18n.t(`system.${provider}.notEnabled`)
    case 'auth/network-request-failed':
      return i18n.t(`system.${provider}.network`)
    default:
      return i18n.t(`system.${provider}.failed`)
  }
}
