import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  Globe,
  MessageSquareLock,
  MessageSquareText,
  Pause,
  Play,
  Scale,
  Search,
  Sparkles,
  Star,
  UserPlus,
  Video,
  type LucideIcon,
} from 'lucide-react'
import SiteFooter from '../components/SiteFooter'
import SiteNav from '../components/SiteNav'
import { routePath } from '../routes/routeMap'
import './HowItWorksPage.css'
import './HowItWorksModern.css'

/** How long each step stays on screen before the walkthrough moves on (ms). */
const STEP_MS = 7000

type StepId = 1 | 2 | 3

const STEPS: { id: StepId; icon: LucideIcon }[] = [
  { id: 1, icon: Search },
  { id: 2, icon: Scale },
  { id: 3, icon: CalendarCheck },
]

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query) return
    const onChange = () => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/** Types `text` one character at a time; shows it whole when motion is reduced. */
function useTypewriter(text: string, enabled: boolean, speedMs = 48) {
  const [count, setCount] = useState(enabled ? 0 : text.length)
  useEffect(() => {
    if (!enabled) {
      setCount(text.length)
      return
    }
    setCount(0)
    const timer = window.setInterval(() => {
      setCount((value) => {
        if (value >= text.length) {
          window.clearInterval(timer)
          return value
        }
        return value + 1
      })
    }, speedMs)
    return () => window.clearInterval(timer)
  }, [text, enabled, speedMs])
  return text.slice(0, count)
}

/* ── Step demos (decorative: the step text next to them carries the meaning) ───────────────────────────────────── */

function ProblemDemo({ animate }: { animate: boolean }) {
  const { t } = useTranslation()
  const typed = useTypewriter(t('howItWorks.demoQuery'), animate)
  const categories = [t('howItWorks.demoCat1'), t('howItWorks.demoCat2'), t('howItWorks.demoCat3')]

  return (
    <div className="hw-demo hw-demo-problem">
      <div className="hw-demo-search">
        <Search size={18} aria-hidden className="hw-demo-search-icon" />
        <span className="hw-demo-search-text">
          {typed || <span className="hw-demo-placeholder">{t('howItWorks.demoSearchPlaceholder')}</span>}
          <span className="hw-demo-caret" />
        </span>
      </div>

      <p className="hw-demo-label">
        <Sparkles size={14} aria-hidden />
        {t('howItWorks.demoSuggested')}
      </p>
      <div className="hw-demo-chips">
        {categories.map((label, index) => (
          <span
            key={label}
            className={`hw-demo-chip${index === 0 ? ' is-picked' : ''}`}
            style={{ animationDelay: `${2.1 + index * 0.18}s` }}
          >
            {index === 0 ? <CheckCircle2 size={14} aria-hidden /> : null}
            {label}
          </span>
        ))}
      </div>

      <div className="hw-demo-ai">
        <span className="hw-demo-ai-avatar">
          <MessageSquareText size={14} aria-hidden />
        </span>
        <p>{t('howItWorks.demoAiHint')}</p>
      </div>
    </div>
  )
}

const DEMO_EXPERTS = [
  { initials: 'AK', name: 'Arta K.', years: 12, rating: 4.9, reviews: 48, fit: 92 },
  { initials: 'BH', name: 'Blerim H.', years: 8, rating: 4.8, reviews: 31, fit: 97 },
  { initials: 'DM', name: 'Drita M.', years: 5, rating: 4.7, reviews: 19, fit: 84 },
]

function CompareDemo() {
  const { t } = useTranslation()
  return (
    <div className="hw-demo hw-demo-compare">
      <p className="hw-demo-label">
        <Scale size={14} aria-hidden />
        {t('howItWorks.demoCompareTitle')}
      </p>
      <div className="hw-demo-experts">
        {DEMO_EXPERTS.map((expert, index) => {
          const best = index === 1
          return (
            <div
              key={expert.name}
              className={`hw-demo-expert${best ? ' is-best' : ''}`}
              style={{ animationDelay: `${0.15 + index * 0.16}s` }}
            >
              {best ? <span className="hw-demo-best">{t('howItWorks.demoBestMatch')}</span> : null}
              <span className="hw-demo-avatar">{expert.initials}</span>
              <strong>{expert.name}</strong>
              <span className="hw-demo-field">{t('howItWorks.demoCat1')}</span>
              <span className="hw-demo-rating">
                <Star size={13} aria-hidden />
                {expert.rating.toFixed(1)}
                <small>· {t('howItWorks.demoReviews', { count: expert.reviews })}</small>
              </span>
              <span className="hw-demo-years">{t('howItWorks.demoYears', { count: expert.years })}</span>
              <span className="hw-demo-meter" aria-hidden>
                <span style={{ width: `${expert.fit}%`, animationDelay: `${0.7 + index * 0.16}s` }} />
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const DEMO_SLOTS = ['09:00', '10:30', '13:00', '14:30', '16:00', '17:30']

function BookDemo() {
  const { t, i18n } = useTranslation()
  // Fixed Monday–Friday week so the weekday labels follow the UI language.
  const days = [0, 1, 2, 3, 4].map((offset) => {
    const date = new Date(2026, 0, 5 + offset)
    return {
      weekday: new Intl.DateTimeFormat(i18n.language, { weekday: 'short' }).format(date),
      day: 12 + offset,
    }
  })

  return (
    <div className="hw-demo hw-demo-book">
      <p className="hw-demo-label">
        <CalendarCheck size={14} aria-hidden />
        {t('howItWorks.demoBookTitle')}
      </p>
      <div className="hw-demo-days">
        {days.map((item, index) => (
          <span key={item.day} className={`hw-demo-day${index === 2 ? ' is-picked' : ''}`}>
            <small>{item.weekday}</small>
            {item.day}
          </span>
        ))}
      </div>
      <div className="hw-demo-slots">
        {DEMO_SLOTS.map((slot, index) => (
          <span
            key={slot}
            className={`hw-demo-slot${index === 3 ? ' is-picked' : ''}${index === 1 ? ' is-taken' : ''}`}
            style={{ animationDelay: `${0.1 + index * 0.07}s` }}
          >
            {slot}
          </span>
        ))}
      </div>
      <div className="hw-demo-mode">
        <Video size={15} aria-hidden />
        {t('howItWorks.demoVideo')}
      </div>

      <div className="hw-demo-confirm">
        <span className="hw-demo-confirm-icon">
          <CheckCircle2 size={30} aria-hidden />
        </span>
        <strong>{t('howItWorks.demoConfirmed')}</strong>
        <p>{t('howItWorks.demoConfirmedText')}</p>
      </div>
    </div>
  )
}

/* ── Page ───────────────────────────────────────────────────────────────────────────────────────────────────────── */

export default function HowItWorksPage() {
  const { t } = useTranslation()
  const reducedMotion = usePrefersReducedMotion()
  const baseId = useId()
  const [active, setActive] = useState<StepId>(1)
  const [paused, setPaused] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [cycle, setCycle] = useState(0)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const autoplay = !reducedMotion && !paused
  const running = autoplay && !hovering

  const goTo = useCallback((step: StepId) => {
    setActive(step)
    setCycle((value) => value + 1)
  }, [])

  const next = useCallback(() => {
    setActive((step) => (step === 3 ? 1 : ((step + 1) as StepId)))
    setCycle((value) => value + 1)
  }, [])

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
    let target: number | null = null
    if (event.key in keys) target = (index + keys[event.key] + STEPS.length) % STEPS.length
    if (event.key === 'Home') target = 0
    if (event.key === 'End') target = STEPS.length - 1
    if (target === null) return
    event.preventDefault()
    goTo(STEPS[target].id)
    tabRefs.current[target]?.focus()
  }

  const panelId = `${baseId}-panel`
  const tabId = (id: StepId) => `${baseId}-tab-${id}`

  const reassurances: { icon: LucideIcon; title: string; text: string }[] = [
    { icon: UserPlus, title: t('howItWorks.r1Title'), text: t('howItWorks.r1Text') },
    { icon: MessageSquareText, title: t('howItWorks.r2Title'), text: t('howItWorks.r2Text') },
    { icon: MessageSquareLock, title: t('howItWorks.r3Title'), text: t('howItWorks.r3Text') },
    { icon: Globe, title: t('howItWorks.r4Title'), text: t('howItWorks.r4Text') },
  ]

  const faqs = [1, 2, 3, 4].map((n) => ({ q: t(`howItWorks.q${n}`), a: t(`howItWorks.a${n}`) }))

  return (
    <div className="tt-shell tt-home hw-shell kh-page hwm">
      <SiteNav />

      <main className="hw">
        {/* HERO */}
        <section className="hw-hero" aria-labelledby="hw-hero-heading">
          <div className="tt-section-inner hw-hero-inner">
            <div className="hw-kicker">
              <BadgeCheck size={14} aria-hidden />
              <span>{t('howItWorks.kicker')}</span>
            </div>
            <h1 id="hw-hero-heading" className="hw-title">
              {t('howItWorks.title')} <span className="hw-title-em">{t('howItWorks.titleEm')}</span>
            </h1>
            <p className="hw-lead">{t('howItWorks.lead')}</p>

            <ol className="hw-hero-path" aria-hidden>
              {STEPS.map(({ id, icon: Icon }) => (
                <li key={id} style={{ animationDelay: `${0.15 + id * 0.12}s` }}>
                  <span className="hw-hero-path-icon">
                    <Icon size={18} />
                  </span>
                  <span>{t(`howItWorks.step${id}Title`)}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* INTERACTIVE WALKTHROUGH */}
        <section className="hw-walk" aria-labelledby="hw-walk-heading">
          <div className="tt-section-inner">
            <div className="hw-walk-head">
              <h2 id="hw-walk-heading">{t('howItWorks.walkTitle')}</h2>
              {!reducedMotion ? (
                <button
                  type="button"
                  className="hw-walk-toggle"
                  onClick={() => setPaused((value) => !value)}
                  aria-pressed={paused}
                >
                  {paused ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />}
                  <span>{paused ? t('howItWorks.play') : t('howItWorks.pause')}</span>
                </button>
              ) : null}
            </div>

            <div
              className="hw-walk-grid"
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') setHovering(true)
              }}
              onPointerLeave={() => setHovering(false)}
            >
              <div className="hw-steps" role="tablist" aria-label={t('howItWorks.stepsLabel')} aria-orientation="vertical">
                {STEPS.map(({ id, icon: Icon }, index) => {
                  const selected = id === active
                  return (
                    <button
                      key={id}
                      ref={(node) => {
                        tabRefs.current[index] = node
                      }}
                      id={tabId(id)}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls={panelId}
                      tabIndex={selected ? 0 : -1}
                      className={`hw-step${selected ? ' is-active' : ''}${id < active ? ' is-done' : ''}`}
                      onClick={() => goTo(id)}
                      onKeyDown={(event) => onTabKeyDown(event, index)}
                    >
                      <span className="hw-step-num" aria-hidden>
                        {id < active ? <CheckCircle2 size={20} /> : <Icon size={20} />}
                      </span>
                      <span className="hw-step-body">
                        <span className="hw-step-kicker">{t('howItWorks.stepLabel', { n: id })}</span>
                        <span className="hw-step-title">{t(`howItWorks.step${id}Title`)}</span>
                        <span className="hw-step-text">{t(`howItWorks.step${id}Text`)}</span>
                      </span>
                      {selected && autoplay ? (
                        <span className="hw-step-progress" aria-hidden>
                          <span
                            key={cycle}
                            style={{ animationDuration: `${STEP_MS}ms`, animationPlayState: running ? 'running' : 'paused' }}
                            onAnimationEnd={next}
                          />
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>

              <div id={panelId} role="tabpanel" aria-labelledby={tabId(active)} className="hw-stage">
                <div className="hw-stage-window" aria-hidden>
                  <div className="hw-stage-bar">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div key={`${active}-${cycle}`} className="hw-stage-body">
                    {active === 1 ? <ProblemDemo animate={!reducedMotion} /> : null}
                    {active === 2 ? <CompareDemo /> : null}
                    {active === 3 ? <BookDemo /> : null}
                  </div>
                </div>

                <ul className="hw-points">
                  {[1, 2, 3].map((n) => (
                    <li key={`${active}-${n}`} style={{ animationDelay: `${0.1 + n * 0.08}s` }}>
                      <CheckCircle2 size={17} aria-hidden />
                      <span>{t(`howItWorks.step${active}Point${n}`)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* REASSURANCE */}
        <section className="hw-reassure" aria-labelledby="hw-reassure-heading">
          <div className="tt-section-inner">
            <h2 id="hw-reassure-heading">{t('howItWorks.reassureTitle')}</h2>
            <div className="hw-reassure-grid">
              {reassurances.map(({ icon: Icon, title, text }) => (
                <div key={title} className="hw-reassure-card">
                  <span className="hw-reassure-icon">
                    <Icon size={20} aria-hidden />
                  </span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="hw-faq" aria-labelledby="hw-faq-heading">
          <div className="tt-section-inner hw-faq-inner">
            <h2 id="hw-faq-heading">{t('howItWorks.faqTitle')}</h2>
            <div className="hw-faq-list">
              {faqs.map(({ q, a }) => (
                <details key={q} className="hw-faq-item">
                  <summary>
                    <span>{q}</span>
                    <ChevronDown size={18} aria-hidden />
                  </summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="hw-final" aria-labelledby="hw-final-heading">
          <div className="tt-section-inner">
            <div className="hw-final-card">
              <h2 id="hw-final-heading">{t('howItWorks.finalTitle')}</h2>
              <p>{t('howItWorks.finalText')}</p>
              <div className="hw-actions">
                <Link to={routePath('services')} className="hw-btn hw-btn-primary">
                  <span>{t('howItWorks.finalCta')}</span>
                  <ArrowRight size={18} aria-hidden />
                </Link>
                <Link to={routePath('aiAssistant')} className="hw-btn hw-btn-ghost">
                  <Sparkles size={16} aria-hidden />
                  <span>{t('howItWorks.ctaAi')}</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
