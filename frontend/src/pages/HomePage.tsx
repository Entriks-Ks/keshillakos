import { useEffect, useRef, useState, type FormEvent } from 'react'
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
<<<<<<< Updated upstream
import { PROFESSION_TAXONOMY, type ProfessionGroupItem } from '../data/taxonomy'
import { localeOfPath, routePath, type Locale } from '../routes/routeMap'
import './HomePage.css'
=======
import heroPlaceholder from '../assets/hero.png'
import HomeHeroVisual from './HomeHeroVisual'
import HomeArticlesSection from './HomeArticlesSection'
import { routePath } from '../routes/routeMap'
import './HomeCategories.css'

const CATEGORY_LEADS: Record<string, string> = {
  'legal-services': 'home.leadLegal',
  'accounting-and-business': 'home.leadAccounting',
}
>>>>>>> Stashed changes

/* =========================================================================
   Homepage v2 (design canvas "Keshillohu – Homepage modern", artboard V2).
   All copy comes from i18n (kh.home.*) or the profession taxonomy, so the
   page renders the same in SQ, EN and DE.
   ========================================================================= */
const TOTAL_STEPS = 7

<<<<<<< Updated upstream
const GROUP_ICONS: Record<string, LucideIcon> = {
  law: Scale,
  notary: FileCheck2,
  tax: Calculator,
  finance: ChartNoAxesCombined,
  formation: Building2,
  management: Briefcase,
  health: HeartPulse,
  more: Grid2x2,
=======
const MATCH_LANGUAGE_KEYS: Record<MatchIntake['language'], string> = {
  Albanian: 'home.albanian',
  German: 'home.german',
  English: 'home.english',
}
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  'home-and-property': House,
  'gardening-and-outdoor': Trees,
  'auto-and-transportation': CarFront,
  'legal-services': Scale,
  'accounting-and-business': Calculator,
  'it-and-technology': Monitor,
  'marketing-and-creative': Megaphone,
  'education-and-tutoring': GraduationCap,
  'translation-and-language': Languages,
  'career-development': TrendingUp,
  'real-estate': Building2,
  'architecture-and-engineering': DraftingCompass,
  'finance-and-insurance': WalletCards,
  'beauty-and-personal-care': Scissors,
  'fitness-and-wellness': Dumbbell,
  'events-and-weddings': PartyPopper,
  'family-and-care': HeartHandshake,
  'diaspora-and-relocation': Plane,
  'personal-and-lifestyle': ShoppingBag,
  'other-services': LayoutGrid,
>>>>>>> Stashed changes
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
  const [activeGroup, setActiveGroup] = useState(0)
  const [question, setQuestion] = useState('')

  const matching = searchMode === 'guided'
<<<<<<< Updated upstream
  const groups = PROFESSION_TAXONOMY
  const current = groups[activeGroup] ?? groups[0]
  const marquee = groups.filter((g) => g.id !== 'more').map((g) => g.title[locale])
=======
  const selectedCategory = categories.find((item) => item._id === selectedCategoryId)
  const subcategoriesLoading = Boolean(selectedCategoryId && subcategoriesResult.categoryId !== selectedCategoryId)
  const subcategories = subcategoriesLoading ? [] : subcategoriesResult.items
  const subcategoriesError = subcategoriesLoading ? '' : subcategoriesResult.error
  const popularCategories = useMemo(
    () => categories.slice(0, POPULAR_CATEGORY_COUNT),
    [categories],
  )
>>>>>>> Stashed changes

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
<<<<<<< Updated upstream
    resetMatch()
=======
    setMatches(null)
    setResultMessage('')
    setEngine('')
    scrollToHero()
    requestAnimationFrame(() => needInputRef.current?.focus())
  }

  function browseOffers(need = intake.need, context: { categoryId?: string; subcategoryId?: string } = {}) {
    const params = new URLSearchParams()
    const query = need.trim()
    if (query) params.set('q', query)
    if (context.categoryId) params.set('categoryId', context.categoryId)
    if (context.subcategoryId) params.set('subcategoryId', context.subcategoryId)
    navigate(routePath('services', { search: params }))
>>>>>>> Stashed changes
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

  function groupDetail(group: ProfessionGroupItem) {
    const Icon = GROUP_ICONS[group.id] ?? Briefcase
    const photo = GROUP_PHOTOS[group.id]
    return (
      <>
        {photo && (
          <div className="khm-detail-photo">
            <img key={photo} src={photo} alt="" width={960} height={540} loading="lazy" decoding="async" />
            <span className="khm-detail-badge">
              <Icon size={20} strokeWidth={1.8} aria-hidden />
            </span>
          </div>
        )}
        <h3>{group.title[locale]}</h3>
        <p>{group.examples[locale]}</p>
        {group.professions.length > 0 && (
          <ul className="khm-chips">
            {group.professions.map((p) => (
              <li key={p.query}>
                <Link to={servicesHref(group, p.query)}>{p.name[locale]}</Link>
              </li>
            ))}
          </ul>
        )}
        <Link to={groupHref(group)} className="kh-btn kh-btn-primary">
          {t('kh.professions.browseCategory')}
        </Link>
      </>
    )
  }

  return (
    <div className="kh-page khm">
      <SiteNav />

      <main>
        {/* ============ 1 · HERO ============ */}
        <section ref={heroRef} className="kh-container khm-hero" aria-labelledby="khm-hero-title">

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

<<<<<<< Updated upstream
                        {matchError && (
                          <p className="khm-error" role="alert">
                            {matchError}
                          </p>
=======
                        {/* Step 7: Contact Method */}
                        {step === 7 && (
                          <fieldset className="hm-wizard-fieldset">
                            <legend className="hm-wizard-legend">{t('home.contact')}</legend>
                            <p className="hm-wizard-hint">{t('home.contactHint')}</p>
                            <div className="hm-choice-cards-grid is-3col">
                              {(
                                [
                                  ['chat', t('dash.chat'), t('home.contactChatDesc'), MessageCircle],
                                  ['phone', t('home.phone'), t('home.contactPhoneDesc'), Phone],
                                  ['email', t('req.email'), t('home.contactEmailDesc'), Mail],
                                ] as const
                              ).map(([value, label, sub, Icon]) => (
                                <button
                                  key={value}
                                  type="button"
                                  className={`hm-choice-card ${intake.contact === value ? 'is-selected' : ''}`}
                                  onClick={() => update('contact', value)}
                                >
                                  <div className="hm-choice-card-icon">
                                    <Icon size={18} aria-hidden />
                                  </div>
                                  <div className="hm-choice-card-body">
                                    <span className="hm-choice-card-title">{label}</span>
                                    <span className="hm-choice-card-sub">{sub}</span>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </fieldset>
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
                                  {m.languages.length > 0 && <li>{m.languages.join(', ')}</li>}
                                  {m.verified && <li>{t('home.verified', { defaultValue: 'I verifikuar' })}</li>}
=======
                                  <li>
                                    {m.languages.length > 0
                                      ? m.languages.join(', ')
                                      : intake.language ? t(MATCH_LANGUAGE_KEYS[intake.language]) : ''}
                                  </li>
                                  {m.verified && <li className="match-verified">{t('home.verified')}</li>}
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
                      <div className="khm-wizard-actions">
                        <button type="button" className="kh-btn kh-btn-outline" onClick={onBack}>
                          {t('home.back', { defaultValue: 'Kthehu' })}
=======
                    </div>
                  )}
                </div>

                {/* Trust Badges under Hero */}
                <div className="hm-hero-pills" aria-label={t('landing.heroPillsLabel')}>
                  <div className="hm-hero-pill">
                    <BadgeCheck size={16} className="hm-pill-icon" aria-hidden />
                    <span>{t('home.trustBadge1')}</span>
                  </div>
                  <div className="hm-hero-pill">
                    <Globe size={16} className="hm-pill-icon" aria-hidden />
                    <span>{t('home.trustBadge2')}</span>
                  </div>
                  <div className="hm-hero-pill">
                    <ShieldCheck size={16} className="hm-pill-icon" aria-hidden />
                    <span>{t('home.trustBadge3')}</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Hero Visual */}
              <div className="tt-hero-visual-col">
                <HomeHeroVisual />
              </div>
            </div>
          </div>
        </section>

        {/* CATEGORIES SECTION */}
        {searchMode !== 'guided' && (
          <section id="categories" className="tt-categories" aria-labelledby="categories-heading">
            <div className="tt-section-inner">
              <div className="tt-section-head">
                <h2 id="categories-heading">{t('home.categories')}</h2>
                <p>{t('home.categoriesLead')}</p>
              </div>

              {categoriesLoading && (
                <p className="muted" role="status">
                  {t('home.loadingCategories')}
                </p>
              )}
              {catalogError && (
                <p className="error" role="alert">
                  {catalogError}
                </p>
              )}
              {!categoriesLoading && !catalogError && categories.length === 0 && (
                <p className="muted">{t('home.noCategories')}</p>
              )}

              {/* Modern Primary Domain Selector Cards */}
              {categories.length > 0 && (
                <div className="hm-category-tabs" role="tablist" aria-label={t('home.categoryGroup')}>
                  {[...categories]
                    .sort((a, b) => Number(a.slug !== 'legal-services') - Number(b.slug !== 'legal-services'))
                    .map((category) => {
                      const Icon = CATEGORY_ICONS[category.slug] ?? BriefcaseBusiness
                      const name = category.name[namesLang] || category.name.sq
                      const isSelected = selectedCategoryId === category._id
                      return (
                        <button
                          key={category._id}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          className={`hm-category-card ${isSelected ? 'is-active' : ''}`}
                          onClick={() => setSelectedCategoryId(category._id)}
                        >
                          <div className="hm-category-mark" aria-hidden>
                            <Icon size={26} strokeWidth={1.8} />
                          </div>
                          <div className="hm-category-body">
                            <span className="hm-category-tag">{t('landing.mainCategory')}</span>
                            <h3 className="hm-category-title">{name}</h3>
                            <p className="hm-category-lead">
                              {t(CATEGORY_LEADS[category.slug] || 'home.leadFallback')}
                            </p>
                          </div>
>>>>>>> Stashed changes
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {!matching && (
              <aside className="khm-concerns" aria-labelledby="khm-concerns-title">
                <div className="khm-concerns-head">
                  <h2 id="khm-concerns-title">{t('kh.home.topicsTitle')}</h2>
                  <p>{t('kh.home.topicsSub')}</p>
                </div>
                <ul>
                  {CONCERN_QUERIES.map((query, i) => (
                    <li key={query}>
                      <Link to={concernHref(query)} className="khm-concern">
                        <span className="khm-concern-n">{String(i + 1).padStart(2, '0')}</span>
                        <span className="khm-concern-label">{t(`kh.home.topic${i + 1}`)}</span>
                        <span className="khm-arrow" aria-hidden>
                          →
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </aside>
            )}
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

        {/* ============ 3 · CATEGORIES (index + detail) ============ */}
        <section className="khm-cats" aria-labelledby="khm-cat-title">
          <div className="kh-container khm-section">
            <div className="khm-section-head">
              <h2 id="khm-cat-title" className="khm-h2">
                {t('kh.home.catTitle')}
              </h2>
              <Link to={routePath('professions')} className="khm-strong-link">
                {t('kh.home.catAll')}
              </Link>
            </div>

            <div className="khm-index-wrap">
              <ol className="khm-index">
                {groups.map((group, i) => {
                  const on = i === activeGroup
                  return (
                    <li key={group.id} className={on ? 'is-on' : undefined}>
                      <button
                        type="button"
                        className="khm-index-row"
                        aria-expanded={on}
                        aria-controls="khm-index-detail"
                        onClick={() => setActiveGroup(i)}
                        onMouseEnter={() => setActiveGroup(i)}
                      >
                        <span className="khm-index-n">{String(i + 1).padStart(2, '0')}</span>
                        {GROUP_PHOTOS[group.id] && (
                          <img
                            className="khm-index-thumb"
                            src={GROUP_PHOTOS[group.id]}
                            alt=""
                            width={56}
                            height={56}
                            loading="lazy"
                            decoding="async"
                          />
                        )}
                        <span className="khm-index-title">{group.title[locale]}</span>
                        <span className="khm-arrow" aria-hidden>
                          {on ? '→' : ''}
                        </span>
                      </button>
                      {on && <div className="khm-detail khm-detail--inline">{groupDetail(group)}</div>}
                    </li>
                  )
                })}
              </ol>
              <div id="khm-index-detail" className="khm-detail khm-detail--side" aria-live="polite">
                {groupDetail(current)}
              </div>
            </div>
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
