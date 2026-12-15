// Load the popup SDK with the lazy auth page, before the user's click.
import '../firebase'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { getErrorMessage } from '../utils/errors'

/** The "or continue with" block: Google and Apple sign-in. */
export default function GoogleAuthButton({ disabled }: { disabled?: boolean }) {
  const { loginWithGoogle, loginWithApple } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [busy, setBusy] = useState<'google' | 'apple' | null>(null)

  async function onClick(provider: 'google' | 'apple') {
    setBusy(provider)
    try {
      const signedIn = provider === 'apple' ? await loginWithApple() : await loginWithGoogle()
      if (signedIn) {
        toast.success(t(provider === 'apple' ? 'auth.apple' : 'auth.google'))
        navigate('/dashboard', { replace: true })
      }
    } catch (err) {
      toast.danger(getErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="auth-google-wrap">
      <p className="auth-divider">
        <span>{t('auth.or')}</span>
      </p>
      <div className="auth-social">
        <button type="button" className="auth-google" disabled={disabled || busy !== null} aria-busy={busy === 'google'} onClick={() => void onClick('google')}>
          {busy === 'google' ? <span className="auth-spinner" aria-hidden="true" /> : <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
            <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.32-1.58-5.03-3.71H.96v2.33A9 9 0 0 0 9 18z" />
            <path fill="#FBBC05" d="M3.97 10.71A5.41 5.41 0 0 1 3.69 9c0-.59.1-1.17.26-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3.01-2.33z" />
            <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
          </svg>}
          {busy === 'google' ? t('auth.entering') : t('auth.googleButton')}
        </button>
        <button type="button" className="auth-google auth-apple" disabled={disabled || busy !== null} aria-busy={busy === 'apple'} onClick={() => void onClick('apple')}>
          {busy === 'apple' ? <span className="auth-spinner" aria-hidden="true" /> : <svg width="16" height="19" viewBox="0 0 814 1000" aria-hidden="true">
            <path fill="currentColor" d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z" />
          </svg>}
          {busy === 'apple' ? t('auth.entering') : t('auth.appleButton')}
        </button>
      </div>
    </div>
  )
}
