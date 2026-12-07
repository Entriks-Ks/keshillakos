import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, InputOTP, Label, REGEXP_ONLY_DIGITS, toast } from '@heroui/react'
import { Mail } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import {
  confirmEmailVerificationCode,
  fetchEmailVerificationStatus,
  sendEmailVerificationCode,
  type EmailVerificationErrorCode,
} from '../api/auth'
import { useAuth } from '../auth/AuthContext'
import ConfirmActionDialog from '../components/ConfirmActionDialog'
import { LogoMark, LogoWordmark } from '../components/Logo'
import { routePath } from '../routes/routeMap'
import { getErrorMessage } from '../utils/errors'
import { verificationErrorKey, formatCountdown } from '../utils/emailVerification'
import './LoginPage.css'

const CODE_LENGTH = 6

type ApiFailure = { code?: EmailVerificationErrorCode; retryAfterSeconds?: number; attemptsRemaining?: number }

function readFailure(err: unknown): ApiFailure {
  if (!axios.isAxiosError(err)) return {}
  const data = err.response?.data as ApiFailure | undefined
  return data && typeof data === 'object' ? data : {}
}

type Feedback = { status: 'success' | 'danger'; message: string }

export default function VerifyEmailPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { pendingVerification, completeEmailVerification, discardPendingRegistration, refreshUser, logout } = useAuth()
  const email = pendingVerification?.email ?? ''

  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [resendAt, setResendAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const autoSent = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const secondsLeft = Math.max(0, Math.ceil((resendAt - now) / 1000))

  // Tick only while a cooldown is running; computing from a timestamp keeps it right in throttled background tabs.
  useEffect(() => {
    if (resendAt <= Date.now()) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [resendAt])

  const startCooldown = useCallback((seconds?: number) => {
    if (!seconds || seconds <= 0) return
    const at = Date.now() + seconds * 1000
    setNow(Date.now())
    setResendAt(at)
  }, [])

  /** Server says the account is already verified (e.g. confirmed in another tab): load it and move on. */
  const finishAlreadyVerified = useCallback(async () => {
    try {
      await refreshUser()
    } catch {
      /* the route guard handles whatever state we end up in */
    }
  }, [refreshUser])

  const resend = useCallback(async (automatic = false) => {
    setSending(true)
    setFeedback(null)
    try {
      const result = await sendEmailVerificationCode(i18n.language)
      startCooldown(result.resendAvailableInSeconds)
      setCode('')
      setCodeError(null)
      setFeedback({ status: 'success', message: t(automatic ? 'verifyEmail.sentNew' : 'verifyEmail.resent') })
      inputRef.current?.focus()
    } catch (err) {
      const failure = readFailure(err)
      if (failure.code === 'EMAIL_ALREADY_VERIFIED') return void finishAlreadyVerified()
      startCooldown(failure.retryAfterSeconds)
      const key = verificationErrorKey(failure.code)
      setFeedback({ status: 'danger', message: key ? t(key) : getErrorMessage(err) })
    } finally {
      setSending(false)
    }
  }, [finishAlreadyVerified, i18n.language, startCooldown, t])

  // Returning visitors (closed the tab, came back later) get their state restored; with no usable code left, a new
  // one is sent once automatically.
  useEffect(() => {
    let cancelled = false
    fetchEmailVerificationStatus()
      .then((status) => {
        if (cancelled) return
        if (status.emailVerified) return void finishAlreadyVerified()
        const wait = status.resendAvailableInSeconds ?? 0
        startCooldown(wait)
        if (!status.hasActiveCode && wait === 0 && !autoSent.current) {
          autoSent.current = true
          void resend(true)
        }
      })
      .catch(() => {
        /* The form still works; resend is available. */
      })
    return () => {
      cancelled = true
    }
  }, [finishAlreadyVerified, resend, startCooldown])

  async function verify(value: string) {
    if (verifying || value.length !== CODE_LENGTH) return
    setVerifying(true)
    setCodeError(null)
    setFeedback(null)
    try {
      const verified = await confirmEmailVerificationCode(value)
      completeEmailVerification(verified)
      toast.success(t('verifyEmail.success'))
      navigate('/dashboard', { replace: true })
    } catch (err) {
      const failure = readFailure(err)
      if (failure.code === 'EMAIL_ALREADY_VERIFIED') return void finishAlreadyVerified()
      const key = verificationErrorKey(failure.code)
      setCodeError(
        failure.code === 'OTP_INVALID' && typeof failure.attemptsRemaining === 'number'
          ? t('verifyEmail.errors.invalidWithAttempts', { count: failure.attemptsRemaining })
          : key ? t(key) : getErrorMessage(err),
      )
      setCode('')
      inputRef.current?.focus()
    } finally {
      setVerifying(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (code.length !== CODE_LENGTH) {
      setCodeError(t('verifyEmail.errors.OTP_FORMAT'))
      inputRef.current?.focus()
      return
    }
    void verify(code)
  }

  async function changeEmail() {
    const prefill = { firstName: pendingVerification?.firstName ?? '', lastName: pendingVerification?.lastName ?? '' }
    setDiscarding(true)
    try {
      await discardPendingRegistration()
      setConfirmDiscard(false)
      navigate(routePath('register'), { replace: true, state: { prefill } })
    } catch (err) {
      setConfirmDiscard(false)
      const failure = readFailure(err)
      if (failure.code === 'EMAIL_ALREADY_VERIFIED') return void finishAlreadyVerified()
      setFeedback({ status: 'danger', message: getErrorMessage(err) })
    } finally {
      setDiscarding(false)
    }
  }

  function backToSignIn() {
    logout()
    navigate(routePath('login'), { replace: true })
  }

  const errorId = 'verify-code-error'

  return (
    <div className="auth-shell">
      <main className="auth-panel verify-panel" aria-labelledby="verify-title">
        <Link to={routePath('home')} className="brand brand-link" aria-label={t('nav.home')}>
          <LogoMark size={36} />
          <LogoWordmark height={23} />
        </Link>

        <h1 id="verify-title">{t('verifyEmail.title')}</h1>
        <p className="auth-lead">{t('verifyEmail.lead', { count: CODE_LENGTH })}</p>
        {email ? (
          <p className="verify-address">
            <Mail size={15} aria-hidden="true" />
            <span className="verify-address-text" translate="no">{email}</span>
          </p>
        ) : null}

        <form onSubmit={onSubmit} className="auth-form verify-form" noValidate>
          <div className="verify-code-field">
            <Label id="verify-code-label">{t('verifyEmail.codeLabel')}</Label>
            <InputOTP
              ref={inputRef}
              maxLength={CODE_LENGTH}
              pattern={REGEXP_ONLY_DIGITS}
              pasteTransformer={(text) => text.replace(/\D/g, '').slice(0, CODE_LENGTH)}
              value={code}
              onChange={(value) => {
                setCode(value)
                if (codeError) setCodeError(null)
              }}
              onComplete={(value) => void verify(value)}
              isInvalid={Boolean(codeError)}
              isDisabled={verifying}
              autoFocus
              aria-labelledby="verify-code-label"
              aria-describedby={codeError ? errorId : undefined}
              aria-invalid={codeError ? true : undefined}
              className="verify-otp"
            >
              <InputOTP.Group>
                <InputOTP.Slot index={0} />
                <InputOTP.Slot index={1} />
                <InputOTP.Slot index={2} />
              </InputOTP.Group>
              <InputOTP.Separator />
              <InputOTP.Group>
                <InputOTP.Slot index={3} />
                <InputOTP.Slot index={4} />
                <InputOTP.Slot index={5} />
              </InputOTP.Group>
            </InputOTP>
            <p id={errorId} className="error verify-error" role="alert">{codeError ?? ''}</p>
          </div>

          <Button
            type="submit"
            size="md"
            className="auth-submit"
            isPending={verifying}
            isDisabled={verifying || code.length !== CODE_LENGTH}
            fullWidth
          >
            {verifying ? t('verifyEmail.verifying') : t('verifyEmail.submit')}
          </Button>
        </form>

        <div className="verify-resend">
          <span className="verify-resend-hint">{t('verifyEmail.noCode')}</span>
          {secondsLeft > 0 ? (
            <span className="verify-countdown" aria-live="off">
              {t('verifyEmail.resendIn', { time: formatCountdown(secondsLeft) })}
            </span>
          ) : (
            <Button variant="ghost" size="sm" className="verify-link" isPending={sending} isDisabled={sending} onPress={() => void resend()}>
              {sending ? t('verifyEmail.sending') : t('verifyEmail.resend')}
            </Button>
          )}
        </div>

        <div aria-live="polite" className="verify-feedback">
          {feedback ? (
            <Alert status={feedback.status}>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description>{feedback.message}</Alert.Description>
              </Alert.Content>
            </Alert>
          ) : null}
        </div>

        <div className="verify-links">
          <Button variant="ghost" size="sm" className="verify-link" onPress={() => setConfirmDiscard(true)}>
            {t('verifyEmail.changeEmail')}
          </Button>
          <Button variant="ghost" size="sm" className="verify-link" onPress={backToSignIn}>
            {t('verifyEmail.backToSignIn')}
          </Button>
        </div>

        <ConfirmActionDialog
          isOpen={confirmDiscard}
          onClose={() => setConfirmDiscard(false)}
          onConfirm={() => void changeEmail()}
          title={t('verifyEmail.changeEmailTitle')}
          description={t('verifyEmail.changeEmailBody', { email })}
          confirmLabel={t('verifyEmail.changeEmailConfirm')}
          pending={discarding}
        />
      </main>
    </div>
  )
}
