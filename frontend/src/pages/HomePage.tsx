import { Suspense, lazy, useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Briefcase,
  Building2,
  Calculator,
  ChartNoAxesCombined,
  FileCheck2,
  Globe,
  Grid2x2,
  HeartPulse,
  Scale,
  Search,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import { fetchCategories, type CatalogCategory } from '../api/catalog'
import { locationLabel, type LocationSelection } from '../api/locations'
import { runMatch, type MatchIntake, type MatchedExpert } from '../api/match'
import LocationSelector from '../components/LocationSelector'
import SendRequestButton from '../components/SendRequestButton'
import SiteNav from '../components/SiteNav'
import SiteFooter from '../components/SiteFooter'
import { catalogLanguage } from '../i18n'
import { getErrorMessage } from '../utils/errors'
import { providerPath, servicePath } from '../utils/publicPaths'
import { useSavedLocation } from '../hooks/useSavedLocation'
import { PROFESSION_TAXONOMY, type ProfessionGroupItem } from '../data/taxonomy'
import { localeOfPath, routePath, type Locale } from '../routes/routeMap'
import { fetchMarketplaceCityCounts } from '../api/providerProfiles'
import type { HeroMapColors } from '../components/HeroKosovoMap'
import './HomePage.css'

/** Hero map with a pin for every municipality. */
const HeroKosovoMap = lazy(() => import('../components/HeroKosovoMap'))

function webglSupported() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/** The map's colours are the theme's own tokens, read again when the theme changes. */
function readMapColors(): HeroMapColors {
  const css = getComputedStyle(document.documentElement)
  const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback
  return {
    accent: token('--kh-accent', '#1F4FD1'),
    surface: token('--kh-surface', '#FFFFFF'),
    ink: token('--kh-ink', '#17202B'),
  }
}

/* =========================================================================
   Homepage v2 (design canvas "Keshillohu – Homepage modern", artboard V2).
   All copy comes from i18n (kh.home.*) or the profession taxonomy, so the
   page renders the same in SQ, EN and DE.
   ========================================================================= */
const TOTAL_STEPS = 7

const GROUP_ICONS: Record<string, LucideIcon> = {
  law: Scale,
  notary: FileCheck2,
  tax: Calculator,
  finance: ChartNoAxesCombined,
  formation: Building2,
  management: Briefcase,
  health: HeartPulse,
  more: Grid2x2,
}

/** Photos already in public/images (no gavels, scales or handshakes, per the brief). */
const GROUP_PHOTOS: Record<string, string> = {
  law: '/images/subcategories/business-consulting.avif',
  notary: '/images/subcategories/notary-and-document-services.avif',
  tax: '/images/subcategories/tax-consulting.avif',
  finance: '/images/subcategories/financial-consulting.avif',
  formation: '/images/subcategories/business-registration.avif',
  management: '/images/hero/desktop-960.webp',
  health: '/images/subcategories/nutrition-and-wellness.avif',
  more: '/images/subcategories/career-coaching.avif',
}

/** Search queries behind the six "common concerns" (labels: kh.home.topic1–6). */
const CONCERN_QUERIES = [
  'themelim biznesi',
  'këshillim tatimor',
  'noter',
  'këshillim financiar',
  'konsulencë biznesi',
  'nutricionist',
]

type SearchMode = 'browse' | 'guided'

type IntakeState = {
  need: string
  audience: MatchIntake['audience'] | ''
  location: string
  language: MatchIntake['language'] | ''
  urgency: MatchIntake['urgency'] | ''
  budget: string
  contact: MatchIntake['contact'] | ''
}

const INITIAL: IntakeState = {
  need: '',
  audience: '',
  location: '',
  language: '',
  urgency: '',
  budget: '',
  contact: '',
}

export default function HomePage() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const locale: Locale =
    localeOfPath(location.pathname) ??
    (i18n.language === 'en' || i18n.language === 'de' ? i18n.language : 'sq')
  const namesLang = catalogLanguage(i18n.language)
  const navigate = useNavigate()
  const heroRef = useRef<HTMLElement | null>(null)
  const needInputRef = useRef<HTMLInputElement | null>(null)
  const [step, setStep] = useState(1)
  const [intake, setIntake] = useState<IntakeState>(INITIAL)
  const { selectedLocation, changeLocation, locationLoading, locationSaving, locationError } =
    useSavedLocation()
  const [loading, setLoading] = useState(false)
  const [matchError, setMatchError] = useState('')
  const [matches, setMatches] = useState<MatchedExpert[] | null>(null)
  const [resultMessage, setResultMessage] = useState('')
  const [engine, setEngine] = useState('')
  const [categories, setCategories] = useState<CatalogCategory[]>([])
  const [searchMode, setSearchMode] = useState<SearchMode>('browse')
  const [question, setQuestion] = useState('')
  // Follow the theme attribute so the 3D maps take the new colours as soon as the theme is toggled.
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
  useEffect(() => {
    const root = document.documentElement
    const observer = new MutationObserver(() => setTheme(root.dataset.theme === 'dark' ? 'dark' : 'light'))
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])
  // Professionals per city (experts and companies, directory included) for the hero map's pins.
  const [cityCounts, setCityCounts] = useState<Record<string, number>>({})
  useEffect(() => {
    const controller = new AbortController()
    void Promise.all(['experts', 'companies'].map((tab) =>
      fetchMarketplaceCityCounts({ tab, includeDirectory: true }, controller.signal).catch(() => ({ total: 0, cities: [] }))))
      .then((results) => {
        if (controller.signal.aborted) return
        const totals: Record<string, number> = {}
        for (const { cities } of results) for (const city of cities) totals[city.slug] = (totals[city.slug] ?? 0) + city.count
        setCityCounts(totals)
      })
    return () => controller.abort()
  }, [])
  const [mapColors, setMapColors] = useState<HeroMapColors>(readMapColors)
  useEffect(() => { setMapColors(readMapColors()) }, [theme])
  const [webgl] = useState(webglSupported)
  const [reduceMotion] = useState(() => {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
  })

  const matching = searchMode === 'guided'
  const groups = PROFESSION_TAXONOMY
  const marquee = groups.filter((g) => g.id !== 'more').map((g) => g.title[locale])

  useEffect(() => {
    setIntake((previous) => ({
      ...previous,
      location: selectedLocation ? locationLabel(selectedLocation, namesLang) : '',
    }))
  }, [selectedLocation, namesLang])

  useEffect(() => {
    const controller = new AbortController()
    fetchCategories(controller.signal)
      .then((items) => setCategories(items.filter((item) => item.isActive)))
      .catch((err: unknown) => {
        // Category links still work without ids (plain text search), so this is not shown to the user.
        if (!controller.signal.aborted) console.warn(getErrorMessage(err))
      })
    return () => controller.abort()
  }, [])

  function update<K extends keyof IntakeState>(key: K, value: IntakeState[K]) {
    setIntake((prev) => ({ ...prev, [key]: value }))
  }

  function selectLocation(value: LocationSelection | null) {
    void changeLocation(value)
  }

  function scrollToHero() {
    requestAnimationFrame(() => {
      heroRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function canContinue() {
    switch (step) {
      case 1:
        return intake.need.trim().length >= 4
      case 2:
        return Boolean(intake.audience)
      case 3:
        return Boolean(intake.location)
      case 4:
        return Boolean(intake.language)
      case 5:
        return Boolean(intake.urgency)
      case 6:
        return true
      case 7:
        return Boolean(intake.contact)
      default:
        return false
    }
  }

  async function finishMatch() {
    if (!intake.audience || !intake.language || !intake.urgency || !intake.contact) return
    setLoading(true)
    setMatchError('')
    setMatches(null)
    try {
      const payload: MatchIntake = {
        need: intake.need.trim(),
        audience: intake.audience,
        location: selectedLocation ? locationLabel(selectedLocation, namesLang) : intake.location,
        cityId: selectedLocation?.city._id,
        language: intake.language,
        urgency: intake.urgency,
        budget: intake.budget.trim() || undefined,
        contact: intake.contact,
      }
      const result = await runMatch(payload)
      if (!result.exact) {
        navigate(routePath('services', { search: 'approx=1' }))
        return
      }
      setMatches(result.matches)
      setResultMessage(result.message)
      setEngine(result.engine)
      setStep(8)
    } catch (err) {
      setMatchError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  function onNext(e?: FormEvent) {
    e?.preventDefault()
    if (!canContinue() || loading) return
    if (step < TOTAL_STEPS) {
      setStep((s) => s + 1)
      return
    }
    void finishMatch()
  }

  function onBack() {
    if (step === 8) {
      setStep(7)
      setMatches(null)
      return
    }
    if (step === 1) {
      startBrowse()
      return
    }
    setStep((s) => Math.max(1, s - 1))
  }

  function resetMatch() {
    setMatches(null)
    setMatchError('')
    setResultMessage('')
    setEngine('')
    scrollToHero()
    requestAnimationFrame(() => needInputRef.current?.focus())
  }

  function startGuided() {
    setSearchMode('guided')
    setStep(1)
    resetMatch()
  }

  function startBrowse() {
    setSearchMode('browse')
    resetMatch()
  }

  function onSearchSubmit(e: FormEvent) {
    e.preventDefault()
    const params = new URLSearchParams()
    const query = intake.need.trim()
    if (query) params.set('q', query)
    navigate(routePath('services', { search: params }))
  }

  function onAskSubmit(e: FormEvent) {
    e.preventDefault()
    const q = question.trim()
    navigate(routePath('aiAssistant', q ? { search: new URLSearchParams({ q }) } : undefined))
  }

  function servicesHref(group: ProfessionGroupItem, query: string) {
    const catalogCategory = categories.find((category) => category.slug === group.categorySlug)
    const search = new URLSearchParams({ q: query })
    if (catalogCategory) search.set('categoryId', catalogCategory._id)
    return routePath('services', { search })
  }

  function groupHref(group: ProfessionGroupItem) {
    if (group.id === 'more') return routePath('professions')
    return servicesHref(group, group.professions[0]?.query ?? group.title[locale])
  }

  function concernHref(query: string) {
    return routePath('services', { search: new URLSearchParams({ q: query }).toString() })
  }

  const steps = [1, 2, 3].map((n) => ({ n, title: t(`kh.home.s${n}`), text: t(`kh.home.s${n}Text`) }))
  const trust = [
    { icon: ShieldCheck, title: t('kh.home.t1'), text: t('kh.home.t1Text') },
    { icon: Banknote, title: t('kh.home.t2'), text: t('kh.home.t2Text') },
    { icon: Globe, title: t('kh.home.t3'), text: t('kh.home.t3Text') },
  ]

  return (
    <div className="kh-page khm">
      <SiteNav />

      <main>
        {/* ============ 1 · HERO ============ */}
        <section ref={heroRef} className="kh-container khm-hero" aria-labelledby="khm-hero-title">
          {/* Hero visual: Kosovo in 3D with a pin and name for every municipality (live, clickable). */}
          {webgl && (
            <div className="khm-hero-map">
              <Suspense fallback={null}>
                <HeroKosovoMap
                  colors={mapColors}
                  counts={cityCounts}
                  countLabel={(count) => t('kosovoMap.count', { count })}
                  onSelect={(city) => navigate(routePath('experts', { search: new URLSearchParams({ q: city.slug === 'gllogoc' ? 'Gllogoc' : city.name }) }))}
                  label={t('kosovoMap.heroLabel')}
                  animate={!reduceMotion}
                />
              </Suspense>
            </div>
          )}

          <div className="khm-hero-row">
            <div className="khm-hero-main">
              <p className="khm-kicker">
                <ShieldCheck size={18} strokeWidth={1.6} aria-hidden />
                {t('kh.home.kicker')}
              </p>
              <h1 id="khm-hero-title" className="khm-h1">
                {t('kh.home.title')}
              </h1>
              <p className="khm-intro">{t('kh.home.intro')}</p>

              {!matching && (
                <>
                  <form className="khm-search" role="search" onSubmit={onSearchSubmit}>
                    <label className="khm-field khm-field--what" htmlFor="khm-q">
                      <Search className="khm-field-icon" size={20} strokeWidth={1.8} aria-hidden />
                      <span className="khm-field-label">{t('kh.home.what')}</span>
                      <input
                        id="khm-q"
                        ref={needInputRef}
                        type="text"
                        name="q"
                        value={intake.need}
                        onChange={(e) => update('need', e.target.value)}
                        placeholder={t('kh.home.placeholder')}
                        autoComplete="off"
                      />
                    </label>
                    <div className="khm-field khm-field--where">
                      <span className="khm-field-label">{t('kh.home.where')}</span>
                      <LocationSelector
                        value={selectedLocation}
                        onChange={selectLocation}
                        disabled={locationLoading || locationSaving}
                        className="kh-location"
                      />
                    </div>
                    <button className="khm-search-btn" type="submit">
                      {t('kh.home.search')}
                      <ArrowRight size={18} strokeWidth={2.2} aria-hidden />
                    </button>
                  </form>

                  {locationError && (
                    <p className="khm-error" role="alert">
                      {locationError}
                    </p>
                  )}

                  <p className="khm-hint">
                    {t('kh.home.hintQ')}{' '}
                    <button type="button" className="khm-textlink" onClick={startGuided}>
                      {t('kh.home.hintLink')}
                    </button>
                  </p>

                  <nav className="khm-quick" aria-label={t('kh.home.topicsTitle')}>
                    <span className="khm-quick-label">{t('kh.home.topicsTitle')}</span>
                    <ul>
                      {CONCERN_QUERIES.map((query, i) => (
                        <li key={query}>
                          <Link to={concernHref(query)}>{t(`kh.home.topic${i + 1}`)}</Link>
                        </li>
                      ))}
                    </ul>
                  </nav>
                </>
              )}

              {matching && (
                <div className="khm-wizard">
                  <button type="button" className="khm-textlink khm-wizard-back" onClick={startBrowse}>
                    <ArrowLeft size={15} aria-hidden />
                    {t('kh.home.backToSearch')}
                  </button>

                  {step <= TOTAL_STEPS && (
                    <div className="khm-wizard-card">
                      <div className="khm-wizard-head">
                        <span className="khm-wizard-title">
                          {t('home.wizardBadge', { defaultValue: 'Përputhje e guiduar' })}
                        </span>
                        <span className="khm-wizard-counter">
                          {step} / {TOTAL_STEPS}
                        </span>
                      </div>
                      <div className="khm-wizard-track" aria-hidden>
                        {Array.from({ length: TOTAL_STEPS }, (_, i) => i + 1).map((s) => (
                          <span key={s} className={s <= step ? 'is-done' : ''} />
                        ))}
                      </div>

                      <form onSubmit={onNext} className="khm-wizard-body">
                        {step === 1 && (
                          <fieldset className="khm-wizard-field">
                            <legend>{t('home.what', { defaultValue: 'Çfarë të nevojitet?' })}</legend>
                            <p className="khm-wizard-hint">
                              {t('home.whatHint', { defaultValue: 'Përshkruaj shkurt çështjen tënde.' })}
                            </p>
                            <input
                              ref={needInputRef}
                              value={intake.need}
                              onChange={(e) => update('need', e.target.value)}
                              placeholder={t('home.whatPlaceholder', {
                                defaultValue: 'p.sh. Dua të regjistroj një biznes të ri...',
                              })}
                              aria-label={t('home.describe', { defaultValue: 'Përshkruaj çështjen' })}
                            />
                          </fieldset>
                        )}
                        {step === 2 && (
                          <fieldset className="khm-wizard-field">
                            <legend>{t('home.who', { defaultValue: 'Për kë është këshilla?' })}</legend>
                            <div className="khm-choices">
                              {(
                                [
                                  ['individual', t('home.individual', { defaultValue: 'Individ' })],
                                  ['business', t('home.business', { defaultValue: 'Biznes' })],
                                ] as const
                              ).map(([value, label]) => (
                                <button
                                  key={value}
                                  type="button"
                                  aria-pressed={intake.audience === value}
                                  className="khm-choice"
                                  onClick={() => update('audience', value)}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </fieldset>
                        )}
                        {step === 3 && (
                          <fieldset className="khm-wizard-field">
                            <legend>{t('home.where', { defaultValue: 'Ku ndodhesh?' })}</legend>
                            <LocationSelector
                              value={selectedLocation}
                              onChange={selectLocation}
                              disabled={locationLoading || locationSaving}
                            />
                          </fieldset>
                        )}
                        {step === 4 && (
                          <fieldset className="khm-wizard-field">
                            <legend>{t('home.language', { defaultValue: 'Në çfarë gjuhe?' })}</legend>
                            <div className="khm-choices">
                              {(
                                [
                                  ['Albanian', t('home.albanian', { defaultValue: 'Shqip' })],
                                  ['German', t('home.german', { defaultValue: 'Gjermanisht' })],
                                  ['English', t('home.english', { defaultValue: 'Anglisht' })],
                                ] as const
                              ).map(([value, label]) => (
                                <button
                                  key={value}
                                  type="button"
                                  aria-pressed={intake.language === value}
                                  className="khm-choice"
                                  onClick={() => update('language', value)}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </fieldset>
                        )}
                        {step === 5 && (
                          <fieldset className="khm-wizard-field">
                            <legend>{t('home.urgent', { defaultValue: 'Sa urgjente është?' })}</legend>
                            <div className="khm-choices">
                              {(
                                [
                                  ['today', t('home.today', { defaultValue: 'Sot' })],
                                  ['this_week', t('home.week', { defaultValue: 'Këtë javë' })],
                                  ['flexible', t('home.flexible', { defaultValue: 'Fleksibël' })],
                                ] as const
                              ).map(([value, label]) => (
                                <button
                                  key={value}
                                  type="button"
                                  aria-pressed={intake.urgency === value}
                                  className="khm-choice"
                                  onClick={() => update('urgency', value)}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </fieldset>
                        )}
                        {step === 6 && (
                          <fieldset className="khm-wizard-field">
                            <legend>{t('home.budget', { defaultValue: 'Buxheti (opsional)' })}</legend>
                            <input
                              value={intake.budget}
                              onChange={(e) => update('budget', e.target.value)}
                              placeholder={t('home.budgetPlaceholder', { defaultValue: 'p.sh. 50' })}
                              aria-label={t('home.budget', { defaultValue: 'Buxheti (opsional)' })}
                            />
                          </fieldset>
                        )}
                        {step === 7 && (
                          <fieldset className="khm-wizard-field">
                            <legend>{t('home.contact', { defaultValue: 'Si dëshiron të kontaktohesh?' })}</legend>
                            <div className="khm-choices">
                              {(
                                [
                                  ['chat', t('dash.chat', { defaultValue: 'Chat' })],
                                  ['phone', t('home.phone', { defaultValue: 'Telefon' })],
                                  ['email', t('req.email', { defaultValue: 'Email' })],
                                ] as const
                              ).map(([value, label]) => (
                                <button
                                  key={value}
                                  type="button"
                                  aria-pressed={intake.contact === value}
                                  className="khm-choice"
                                  onClick={() => update('contact', value)}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </fieldset>
                        )}

                        {matchError && (
                          <p className="khm-error" role="alert">
                            {matchError}
                          </p>
                        )}

                        <div className="khm-wizard-actions">
                          <button type="button" className="kh-btn kh-btn-outline" onClick={onBack} disabled={loading}>
                            {step === 1
                              ? t('home.changeMode', { defaultValue: 'Ndrysho modalitetin' })
                              : t('home.back', { defaultValue: 'Kthehu' })}
                          </button>
                          <button type="submit" className="kh-btn kh-btn-primary" disabled={!canContinue() || loading}>
                            {loading
                              ? t('home.finding', { defaultValue: 'Duke kërkuar...' })
                              : step === TOTAL_STEPS
                                ? t('home.find', { defaultValue: 'Gjej' })
                                : t('home.next', { defaultValue: 'Vazhdo' })}
                            {!loading && <ArrowRight size={16} aria-hidden />}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {step === 8 && (
                    <div className="khm-wizard-card">
                      <h2 className="khm-results-title">
                        {resultMessage || t('home.results', { defaultValue: 'Rezultatet' })}
                      </h2>
                      <p className="khm-wizard-hint">
                        {t('home.based', { defaultValue: 'Bazuar në përshkrimin tënd' })}
                        {engine === 'gemini' ? ` · ${t('home.ai', { defaultValue: 'AI' })}` : null}.
                      </p>
                      {!matches || matches.length === 0 ? (
                        <p className="khm-muted">{t('home.none', { defaultValue: 'Asnjë profesionist nuk u gjet.' })}</p>
                      ) : (
                        <ol className="khm-matches">
                          {matches.map((m, index) => (
                            <li key={`${m.source}-${m.id}`} className="khm-match">
                              <span className="khm-match-rank">{index + 1}</span>
                              <div className="khm-match-body">
                                <h3>{m.title}</h3>
                                <p className="khm-muted">
                                  {m.categoryLabel}
                                  {m.specialty ? ` · ${m.specialty}` : ''}
                                </p>
                                <ul className="khm-match-meta">
                                  <li>{m.location}</li>
                                  {m.languages.length > 0 && <li>{m.languages.join(', ')}</li>}
                                  {m.verified && <li>{t('home.verified', { defaultValue: 'I verifikuar' })}</li>}
                                  <li>{m.respondsWithin}</li>
                                </ul>
                                <p className="khm-match-reason">{m.reason}</p>
                                <p className="khm-match-provider">
                                  <span className="khm-muted">
                                    {t('home.provider', { defaultValue: 'Profesionisti' })}:{' '}
                                  </span>
                                  <strong>{m.companyName || m.name}</strong>
                                </p>
                                <div className="khm-match-actions">
                                  {m.source === 'service' ? (
                                    <Link to={servicePath({ id: m.id, title: m.title })}>
                                      {t('home.details', { defaultValue: 'Detaje' })} →
                                    </Link>
                                  ) : (
                                    <Link to={providerPath({ uid: m.providerUid, name: m.companyName || m.name })}>
                                      {t('home.profile', { defaultValue: 'Profili' })} →
                                    </Link>
                                  )}
                                  <SendRequestButton
                                    providerUid={m.providerUid}
                                    providerId={m.providerId}
                                    providerName={m.companyName || m.name}
                                    categoryId={m.categoryId}
                                    serviceId={m.source === 'service' ? m.id : undefined}
                                    serviceTitle={m.title}
                                    intake={{
                                      need: intake.need,
                                      location: selectedLocation
                                        ? locationLabel(selectedLocation, namesLang)
                                        : intake.location,
                                      language: intake.language as MatchIntake['language'],
                                      urgency: intake.urgency as MatchIntake['urgency'],
                                      contact: intake.contact as MatchIntake['contact'],
                                    }}
                                  />
                                </div>
                              </div>
                            </li>
                          ))}
                        </ol>
                      )}
                      <div className="khm-wizard-actions">
                        <button type="button" className="kh-btn kh-btn-outline" onClick={onBack}>
                          {t('home.back', { defaultValue: 'Kthehu' })}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ============ 2 · MARQUEE ============ */}
        <div className="khm-marquee" aria-hidden>
          <div className="khm-marquee-track">
            {[...marquee, ...marquee].map((label, i) => (
              <span key={`${label}-${i}`}>{label}</span>
            ))}
          </div>
        </div>

        {/* ============ 3 · CATEGORIES (bento grid: every group and its top professions at a glance) ============ */}
        <section className="khm-cats" aria-labelledby="khm-cat-title">
          <div className="kh-container khm-section">
            <div className="khm-section-head">
              <div>
                <h2 id="khm-cat-title" className="khm-h2">
                  {t('kh.home.catTitle')}
                </h2>
                <p className="khm-cats-lead">{t('kh.home.catLead')}</p>
              </div>
              <Link to={routePath('professions')} className="khm-strong-link">
                {t('kh.home.catAll')}
              </Link>
            </div>

            <ul className="khm-bento">
              {groups.map((group, i) => {
                const Icon = GROUP_ICONS[group.id] ?? Briefcase
                const photo = GROUP_PHOTOS[group.id]
                const isMore = group.id === 'more'
                const shown = group.professions.slice(0, 3)
                const rest = group.professions.length - shown.length
                return (
                  <li key={group.id} className={`khm-cat${isMore ? ' khm-cat--more' : ''}`}>
                    <div className="khm-cat-media">
                      {photo && !isMore && (
                        <img src={photo} alt="" width={480} height={270} loading="lazy" decoding="async" />
                      )}
                      <span className="khm-cat-icon" aria-hidden>
                        <Icon size={18} strokeWidth={1.8} />
                      </span>
                      <span className="khm-cat-n" aria-hidden>
                        {String(i + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="khm-cat-body">
                      <h3 className="khm-cat-title">
                        <Link to={groupHref(group)} className="khm-cat-link">
                          {isMore ? t('kh.home.catMore') : group.title[locale]}
                        </Link>
                      </h3>
                      <p className="khm-cat-text">{group.examples[locale]}</p>
                      {shown.length > 0 && (
                        <ul className="khm-cat-tags">
                          {shown.map((p) => (
                            <li key={p.query}>
                              <Link to={servicesHref(group, p.query)}>{p.name[locale]}</Link>
                            </li>
                          ))}
                          {rest > 0 && (
                            <li className="khm-cat-rest" aria-hidden>
                              +{rest}
                            </li>
                          )}
                        </ul>
                      )}
                      <div className="khm-cat-foot" aria-hidden>
                        <span>{isMore ? t('kh.home.catMoreGo').replace(/\s*→\s*$/, '') : t('kh.professions.browseCategory').replace(/\s*→\s*$/, '')}</span>
                        <span className="khm-cat-arrow">→</span>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>

        {/* ============ 4 · HOW IT WORKS ============ */}
        <section className="khm-dark" aria-labelledby="khm-how-title">
          <div className="kh-container khm-section">
            <div className="khm-section-head">
              <h2 id="khm-how-title" className="khm-h2">
                {t('kh.home.howBig')
                  .split('|')
                  .map((line, i) => (
                    <span key={i} className="khm-line">
                      {line.trim()}
                    </span>
                  ))}
              </h2>
              <p className="khm-dark-lead">{t('kh.home.howLead')}</p>
            </div>
            <ol className="khm-steps">
              {steps.map((s) => (
                <li key={s.n}>
                  <span className="khm-step-n" aria-hidden>
                    {String(s.n).padStart(2, '0')}
                  </span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ============ 5 · TRUST ============ */}
        <section className="kh-container khm-section" aria-labelledby="khm-trust-title">
          <h2 id="khm-trust-title" className="khm-statement">
            {t('kh.home.trustBig')} <span>{t('kh.home.trustBigMuted')}</span>
          </h2>
          <div className="khm-trust-grid">
            {trust.map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <Icon size={26} strokeWidth={1.6} aria-hidden />
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ============ 6 · CTA PAIR ============ */}
        <section className="kh-container khm-section khm-section--tight" aria-label={t('kh.home.ctaLabel')}>
          <div className="khm-cta-pair">
            <div className="khm-cta">
              <h2>{t('kh.home.cta1Title')}</h2>
              <p>{t('kh.home.cta1Text')}</p>
              <form className="khm-ask" onSubmit={onAskSubmit}>
                <label htmlFor="khm-ask" className="kh-visually-hidden khm-sr">
                  {t('kh.home.askLabel')}
                </label>
                <input
                  id="khm-ask"
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={t('kh.home.askPlaceholder')}
                  autoComplete="off"
                />
                <button type="submit" className="kh-btn kh-btn-dark">
                  {t('kh.home.askBtn')}
                </button>
              </form>
            </div>
            <div className="khm-cta khm-cta--accent">
              <h2>{t('kh.home.cta2Title')}</h2>
              <p>{t('kh.home.cta2Text')}</p>
              <Link to={routePath('plans')} className="kh-btn kh-btn-light">
                {t('kh.home.cta2Btn')} →
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
