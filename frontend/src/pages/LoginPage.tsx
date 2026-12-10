import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, FieldError, InputGroup, Label, TextField, toast } from '@heroui/react'
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { useAuth } from '../auth/AuthContext'
import AuthShowcase from '../components/AuthShowcase'
import GoogleAuthButton from '../components/GoogleAuthButton'
import { LogoMark, LogoWordmark } from '../components/Logo'
import { getErrorMessage } from '../utils/errors'
import { routePath } from '../routes/routeMap'
import './LoginPage.css'

/** Messages are i18n keys, translated where they are displayed. */
const loginSchema = z.object({
  email: z.string().trim().min(1, 'auth.emailRequired').email('auth.emailInvalid'),
  password: z.string().min(6, 'auth.passwordShort'),
})

type LoginField = 'email' | 'password'

export default function LoginPage() {
  const { t } = useTranslation()
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<LoginField, string>>>({})
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const result = loginSchema.safeParse({ email, password })
    if (!result.success) {
      const next: Partial<Record<LoginField, string>> = {}
      for (const issue of result.error.issues) {
        const field = issue.path[0]
        if ((field === 'email' || field === 'password') && !next[field]) next[field] = issue.message
      }
      setFieldErrors(next)
      return
    }
    setFieldErrors({})
    setSubmitting(true)
    try {
      const signedIn = await login(email, password)
      if (signedIn.emailVerified === false) {
        navigate(routePath('verifyEmail'), { replace: true })
        return
      }
      toast.success(t('auth.hello'))
      navigate('/dashboard', { replace: true })
    } catch (err) {
      toast.danger(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <Link to={routePath('home')} className="auth-back">
        <ArrowLeft size={16} aria-hidden="true" />
        {t('kh.listing.home')}
      </Link>
      <div className="login-split">
        <AuthShowcase />
        <div className="auth-panel">
        <Link to={routePath('home')} className="brand brand-link" aria-label={t('nav.home')}>
          <LogoMark size={36} />
          <LogoWordmark height={23} />
        </Link>
        <h1>{t('auth.welcome')}</h1>
        <p className="auth-lead">{t('auth.loginLead')}</p>

        <form onSubmit={onSubmit} className="auth-form login-form" noValidate>
          <TextField isInvalid={Boolean(fieldErrors.email)} validationBehavior="aria" fullWidth>
            <Label>{t('req.email')}</Label>
<<<<<<< Updated upstream
            <InputGroup fullWidth>
              <InputGroup.Prefix>
                <Mail size={18} aria-hidden="true" />
              </InputGroup.Prefix>
              <InputGroup.Input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setFieldErrors((current) => ({ ...current, email: undefined }))
                }}
              />
            </InputGroup>
=======
            <Input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setFieldErrors((current) => ({ ...current, email: undefined }))
              }}
            />
>>>>>>> Stashed changes
            <FieldError>{fieldErrors.email ? t(fieldErrors.email) : null}</FieldError>
          </TextField>
          <TextField isInvalid={Boolean(fieldErrors.password)} validationBehavior="aria" fullWidth>
            <Label>{t('auth.password')}</Label>
            <InputGroup fullWidth>
              <InputGroup.Prefix>
                <Lock size={18} aria-hidden="true" />
              </InputGroup.Prefix>
              <InputGroup.Input
                type={passwordVisible ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setFieldErrors((current) => ({ ...current, password: undefined }))
                }}
              />
              <InputGroup.Suffix>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  isIconOnly
                  aria-label={passwordVisible ? t('auth.hide') : t('auth.show')}
                  aria-pressed={passwordVisible}
                  onPress={() => setPasswordVisible((visible) => !visible)}
                >
                  {passwordVisible ? <Eye size={18} aria-hidden="true" /> : <EyeOff size={18} aria-hidden="true" />}
                </Button>
              </InputGroup.Suffix>
            </InputGroup>
            <FieldError>{fieldErrors.password ? t(fieldErrors.password) : null}</FieldError>
          </TextField>

          <Button type="submit" size="md" className="auth-submit" isDisabled={submitting} fullWidth>
            {submitting ? t('auth.entering') : t('auth.login')}
          </Button>
        </form>

        <GoogleAuthButton disabled={submitting} />

        <p className="switch">
          {t('auth.noAccount')} <Link to={routePath('register')}>{t('auth.register')}</Link>
        </p>
        </div>
      </div>
    </div>
  )
}
