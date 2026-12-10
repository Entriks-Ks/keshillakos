import { useTranslation } from 'react-i18next'
<<<<<<< Updated upstream
import { Dropdown, Label } from '@heroui/react'
import { Check, ChevronDown, Globe } from 'lucide-react'
=======
>>>>>>> Stashed changes
import { useLocation, useNavigate } from 'react-router-dom'
import { applyLanguage, LANGUAGES, type AppLanguage } from '../i18n'
import { KEEP_SCROLL_STATE, switchLocaleUrl } from '../routes/routeMap'

/** Each language named in itself, so people find their own language. */
const NATIVE_NAMES: Record<string, string> = { sq: 'Shqip', en: 'English', de: 'Deutsch' }

export default function LanguageSwitcher({
  variant = 'pill',
  className = '',
}: {
  /** pill = segmented control; text = inline links; dropdown = compact select; menu = globe button + named list. */
  variant?: 'pill' | 'text' | 'dropdown' | 'menu'
  className?: string
} = {}) {
  const { i18n, t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const current = (i18n.resolvedLanguage || i18n.language || 'sq').slice(0, 2)

  function choose(language: AppLanguage) {
    // Public pages: same page, same id/filters/hash, in the new language's URL. Dashboards are language-neutral.
    const target = switchLocaleUrl(location.pathname, location.search, location.hash, language)
    applyLanguage(language)
    if (target && target !== `${location.pathname}${location.search}${location.hash}`) {
      const state = typeof location.state === 'object' && location.state !== null ? location.state : {}
      navigate(target, { state: { ...state, ...KEEP_SCROLL_STATE } })
    }
  }

<<<<<<< Updated upstream
  if (variant === 'text') {
    return (
      <span className={`kh-lang ${className}`.trim()} role="group" aria-label={t('lang.label')}>
        {LANGUAGES.map((language, index) => (
          <span key={language}>
            {index > 0 ? <span aria-hidden="true"> · </span> : null}
            <button
              type="button"
              lang={language}
              aria-pressed={current === language}
              onClick={() => choose(language as AppLanguage)}
            >
              {language.toUpperCase()}
            </button>
          </span>
        ))}
      </span>
    )
  }

  if (variant === 'menu') {
    return (
      <Dropdown>
        <Dropdown.Trigger className={`kh-lang-menu ${className}`.trim()} aria-label={t('lang.label')}>
          <Globe size={17} strokeWidth={1.8} aria-hidden />
          <span className="kh-lang-menu-code">{current.toUpperCase()}</span>
          <ChevronDown size={14} aria-hidden className="kh-lang-menu-caret" />
        </Dropdown.Trigger>
        <Dropdown.Popover placement="bottom end" className="kh-lang-popover">
          <Dropdown.Menu aria-label={t('lang.label')} className="kh-lang-list">
            {LANGUAGES.map((language) => (
              <Dropdown.Item
                key={language}
                id={language}
                textValue={NATIVE_NAMES[language]}
                onAction={() => choose(language as AppLanguage)}
              >
                <span className="kh-lang-item-code" aria-hidden>
                  {language.toUpperCase()}
                </span>
                <Label lang={language}>{NATIVE_NAMES[language]}</Label>
                {current === language ? <Check size={16} aria-hidden className="kh-lang-item-check" /> : null}
              </Dropdown.Item>
            ))}
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
    )
  }

  if (variant === 'dropdown') {
    return (
      <label className={`kh-language-select ${className}`.trim()}>
        <span className="sr-only">{t('lang.label')}</span>
        <select
          value={current}
          aria-label={t('lang.label')}
          onChange={(event) => choose(event.target.value as AppLanguage)}
        >
          {LANGUAGES.map((language) => (
            <option key={language} value={language}>{language.toUpperCase()}</option>
          ))}
        </select>
      </label>
    )
  }

=======
>>>>>>> Stashed changes
  return (
    <div className={`kk-lang ${className}`.trim()} role="group" aria-label={t('lang.label')}>
      {LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          className={current === language ? 'is-active' : undefined}
          aria-pressed={current === language}
          onClick={() => choose(language as AppLanguage)}
        >
          {language.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
