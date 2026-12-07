import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button, Input, toast } from '@heroui/react'
import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  Calculator,
  Calendar,
  CarFront,
  Clock,
  DraftingCompass,
  Dumbbell,
  Globe,
  GraduationCap,
  HeartHandshake,
  House,
  Languages,
  LayoutGrid,
  Mail,
  Megaphone,
  MessageCircle,
  Monitor,
  PartyPopper,
  Phone,
  Plane,
  Scale,
  Scissors,
  ShoppingBag,
  Trees,
  TrendingUp,
  User,
  WalletCards,
  type LucideIcon,
  Compass,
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
import { PROFESSION_TAXONOMY } from '../data/taxonomy'
import { localeOfPath, routePath, type Locale } from '../routes/routeMap'
import './HomeCategories.css'
import './HomePage.css'

const TOTAL_STEPS = 7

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
}

const PROFESSION_GROUP_ICONS: Record<string, LucideIcon> = {
  law: Scale,
  notary: BriefcaseBusiness,
  tax: Calculator,
  finance: WalletCards,
  formation: Building2,
  management: TrendingUp,
  health: HeartHandshake,
}

const VISIBLE_CATEGORY_COUNT = 7

/** "Common requests" in the hero: each opens the matching category (or a text search if it does not exist). */
const HERO_TOPICS: Array<{ label: string; category: string }> = [
  { label: 'kh.home.topic1', category: 'accounting-and-business' },
  { label: 'kh.home.topic2', category: 'accounting-and-business' },
  { label: 'kh.home.topic3', category: 'legal-services' },
  { label: 'kh.home.topic4', category: 'finance-and-insurance' },
  { label: 'kh.home.topic5', category: 'career-development' },
  { label: 'kh.home.topic6', category: 'fitness-and-wellness' },
]

const HOW_STEPS = [
  { title: 'kh.home.s1', text: 'kh.home.s1Text' },
  { title: 'kh.home.s2', text: 'kh.home.s2Text' },
  { title: 'kh.home.s3', text: 'kh.home.s3Text' },
]

const TRUST_POINTS = [
  { title: 'kh.home.t1', text: 'kh.home.t1Text' },
  { title: 'kh.home.t2', text: 'kh.home.t2Text' },
  { title: 'kh.home.t3', text: 'kh.home.t3Text' },
]

type SearchMode = 'choose' | 'guided' | 'browse'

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
  const locale: Locale = localeOfPath(location.pathname) ?? (i18n.language === 'en' || i18n.language === 'de' ? i18n.language : 'sq')
  const namesLang = catalogLanguage(i18n.language)
  const navigate = useNavigate()
  const heroRef = useRef<HTMLElement | null>(null)
  const needInputRef = useRef<HTMLInputElement | null>(null)
  const [step, setStep] = useState(1)
  const [intake, setIntake] = useState<IntakeState>(INITIAL)
  const { selectedLocation, changeLocation, locationLoading, locationSaving, locationError } = useSavedLocation()
  const [loading, setLoading] = useState(false)
  const [matches, setMatches] = useState<MatchedExpert[] | null>(null)
  const [discoveryContext, setDiscoveryContext] = useState<{ categoryId?: string; subcategoryId?: string }>({})
  const [resultMessage, setResultMessage] = useState('')
  const [engine, setEngine] = useState('')
  const [categories, setCategories] = useState<CatalogCategory[]>([])
  const [catalogError, setCatalogError] = useState('')
  const [searchMode, setSearchMode] = useState<SearchMode>('browse')

  const matching = searchMode === 'guided'
  useEffect(() => {
    setIntake((previous) => ({
      ...previous,
      location: selectedLocation ? locationLabel(selectedLocation, namesLang) : '',
    }))
  }, [selectedLocation, namesLang])

  useEffect(() => {
    const controller = new AbortController()
    fetchCategories(controller.signal)
      .then((items) => {
        const active = items
          .filter((item) => item.isActive)
          .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
        setCategories(active)
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setCatalogError(getErrorMessage(err))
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
    setMatches(null)
    try {
      const payload: MatchIntake = {
        need: intake.need.trim(),
        audience: intake.audience,
        location: selectedLocation ? locationLabel(selectedLocation, namesLang) : intake.location,
        cityId: selectedLocation?.city._id,
        ...discoveryContext,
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
      toast.danger(getErrorMessage(err))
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
      setSearchMode('browse')
      return
    }
    setStep((s) => Math.max(1, s - 1))
  }

  function resetAll() {
    setIntake({ ...INITIAL, location: selectedLocation ? locationLabel(selectedLocation, namesLang) : '' })
    setDiscoveryContext({})
    setSearchMode('browse')
    setStep(1)
    setMatches(null)
    setResultMessage('')
    setEngine('')
  }

  function startGuided() {
    setDiscoveryContext({})
    setSearchMode('guided')
    setStep(1)
    setMatches(null)
    setResultMessage('')
    setEngine('')
    scrollToHero()
    requestAnimationFrame(() => needInputRef.current?.focus())
  }

  function startBrowse() {
    setSearchMode('browse')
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
  }

  function onSearchSubmit(e: FormEvent) {
    e.preventDefault()
    browseOffers(intake.need)
  }

  function topicHref(topic: (typeof HERO_TOPICS)[number]) {
    const category = categories.find((item) => item.slug === topic.category)
    const params = new URLSearchParams()
    if (category) params.set('categoryId', category._id)
    else params.set('q', t(topic.label))
    return routePath('services', { search: params })
  }

  function professionGroupHref(group: (typeof PROFESSION_TAXONOMY)[number]) {
    const catalogCategory = categories.find((category) => category.slug === group.categorySlug)
    const search = new URLSearchParams({ q: group.professions[0]?.query ?? group.title[locale] })
    if (catalogCategory) search.set('categoryId', catalogCategory._id)
    return routePath('services', { search })
  }

  return (
    <div className="kh-page kh-home">
      <SiteNav />

      <main>
        <section ref={heroRef} className="kh-container kh-hero" aria-labelledby="kh-hero-heading">
          <div className="kh-hero-main">
            <h1 id="kh-hero-heading">{t('kh.home.title')}</h1>
            <p className="kh-intro">{t('kh.home.intro')}</p>

            {!matching && (
              <>
                <form className="kh-search" role="search" onSubmit={onSearchSubmit}>
                  <label className="kh-search-what">
                    {t('kh.home.what')}
                    <input
                      ref={needInputRef}
                      type="text"
                      name="q"
                      value={intake.need}
                      onChange={(e) => update('need', e.target.value)}
                      placeholder={t('kh.home.placeholder')}
                      autoComplete="off"
                    />
                  </label>
                  <div className="kh-search-where">
                    <span aria-hidden="true">{t('kh.home.where')}</span>
                    <LocationSelector
                      value={selectedLocation}
                      onChange={selectLocation}
                      disabled={locationLoading || locationSaving}
                      className="kh-location"
                    />
                  </div>
                  <button className="kh-btn kh-btn-primary" type="submit">
                    {t('kh.home.search')}
                  </button>
                </form>
                {locationError && (
                  <p className="tt-location-save-error" role="alert">
                    {locationError}
                  </p>
                )}
                <p className="kh-hint">
                  {t('kh.home.hintQ')}{' '}
                  <button type="button" className="kh-link-button" onClick={startGuided}>
                    {t('kh.home.hintLink')}
                  </button>
                </p>
              </>
            )}

            {matching && (
              <div className="kh-wizard hm-search-container">
                <button type="button" className="kh-link-button kh-wizard-back" onClick={startBrowse}>
                  {t('kh.home.backToSearch')}
                </button>
              {/* Guided 7-Step Matching Flow */}
              {matching && step <= TOTAL_STEPS && (
                <div className="hm-wizard-card">
                  <div className="hm-wizard-header">
                    <div className="hm-wizard-badge-row">
                      <span className="hm-wizard-badge">
                        <Compass size={13} aria-hidden />
                        {t('home.wizardBadge')}
                      </span>
                      <span className="hm-wizard-step-counter">
                        {t('home.stepOf', { step, total: TOTAL_STEPS })}
                      </span>
                    </div>

                    {/* 7-Segment Stepper Track */}
                    <div className="hm-wizard-stepper-track" aria-hidden>
                      {Array.from({ length: TOTAL_STEPS }, (_, i) => i + 1).map((s) => (
                        <div
                          key={s}
                          className={`hm-wizard-step-segment ${
                            s < step ? 'is-completed' : s === step ? 'is-active' : ''
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <form onSubmit={onNext} className="hm-wizard-body">
                    {/* Step 1: Need Description */}
                    {step === 1 && (
                      <fieldset className="hm-wizard-fieldset">
                        <legend className="hm-wizard-legend">{t('home.what')}</legend>
                        <p className="hm-wizard-hint">{t('home.whatHint')}</p>
                        <Input
                          ref={needInputRef}
                          value={intake.need}
                          onChange={(e) => update('need', e.target.value)}
                          placeholder={t('home.whatPlaceholder')}
                          fullWidth
                          aria-label={t('home.describe')}
                        />
                        <div className="hm-prompt-ideas">
                          {[
                            t('home.promptIdea1'),
                            t('home.promptIdea2'),
                            t('home.promptIdea3'),
                            t('home.promptIdea4'),
                          ].map((idea) => (
                            <button
                              key={idea}
                              type="button"
                              className="hm-prompt-chip"
                              onClick={() => update('need', idea)}
                            >
                              + {idea}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    )}

                    {/* Step 2: Audience */}
                    {step === 2 && (
                      <fieldset className="hm-wizard-fieldset">
                        <legend className="hm-wizard-legend">{t('home.who')}</legend>
                        <p className="hm-wizard-hint">{t('home.whoHint')}</p>
                        <div className="hm-choice-cards-grid">
                          <button
                            type="button"
                            className={`hm-choice-card ${intake.audience === 'individual' ? 'is-selected' : ''}`}
                            onClick={() => update('audience', 'individual')}
                          >
                            <div className="hm-choice-card-icon">
                              <User size={20} aria-hidden />
                            </div>
                            <div className="hm-choice-card-body">
                              <span className="hm-choice-card-title">{t('home.individual')}</span>
                              <span className="hm-choice-card-sub">{t('home.individualDesc')}</span>
                            </div>
                          </button>

                          <button
                            type="button"
                            className={`hm-choice-card ${intake.audience === 'business' ? 'is-selected' : ''}`}
                            onClick={() => update('audience', 'business')}
                          >
                            <div className="hm-choice-card-icon">
                              <Building2 size={20} aria-hidden />
                            </div>
                            <div className="hm-choice-card-body">
                              <span className="hm-choice-card-title">{t('home.business')}</span>
                              <span className="hm-choice-card-sub">{t('home.businessDesc')}</span>
                            </div>
                          </button>
                        </div>
                      </fieldset>
                    )}

                    {/* Step 3: Location */}
                    {step === 3 && (
                      <fieldset className="hm-wizard-fieldset">
                        <legend className="hm-wizard-legend">{t('home.where')}</legend>
                        <p className="hm-wizard-hint">{t('home.whereHint')}</p>
                        <LocationSelector
                          value={selectedLocation}
                          onChange={selectLocation}
                          disabled={locationLoading || locationSaving}
                          className="tt-location-selector--wizard"
                        />
                        {locationError && (
                          <p className="tt-location-save-error" role="alert">
                            {locationError}
                          </p>
                        )}
                      </fieldset>
                    )}

                    {/* Step 4: Language */}
                    {step === 4 && (
                      <fieldset className="hm-wizard-fieldset">
                        <legend className="hm-wizard-legend">{t('home.language')}</legend>
                        <p className="hm-wizard-hint">{t('home.languageHint')}</p>
                        <div className="hm-choice-cards-grid is-3col">
                          {(
                            [
                              ['Albanian', t('home.albanian'), t('home.langAlbanianDesc'), Languages],
                              ['German', t('home.german'), t('home.langGermanDesc'), Globe],
                              ['English', t('home.english'), t('home.langEnglishDesc'), Globe],
                            ] as const
                          ).map(([value, label, sub, Icon]) => (
                            <button
                              key={value}
                              type="button"
                              className={`hm-choice-card ${intake.language === value ? 'is-selected' : ''}`}
                              onClick={() => update('language', value)}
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
                    )}

                    {/* Step 5: Urgency */}
                    {step === 5 && (
                      <fieldset className="hm-wizard-fieldset">
                        <legend className="hm-wizard-legend">{t('home.urgent')}</legend>
                        <p className="hm-wizard-hint">{t('home.urgentHint')}</p>
                        <div className="hm-choice-cards-grid is-3col">
                          {(
                            [
                              ['today', t('home.today'), t('home.urgentTodayDesc'), Clock],
                              ['this_week', t('home.week'), t('home.urgentWeekDesc'), Calendar],
                              ['flexible', t('home.flexible'), t('home.urgentFlexDesc'), Clock],
                            ] as const
                          ).map(([value, label, sub, Icon]) => (
                            <button
                              key={value}
                              type="button"
                              className={`hm-choice-card ${intake.urgency === value ? 'is-selected' : ''}`}
                              onClick={() => update('urgency', value)}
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
                    )}

                    {/* Step 6: Budget (Optional) */}
                    {step === 6 && (
                      <fieldset className="hm-wizard-fieldset">
                        <legend className="hm-wizard-legend">{t('home.budget')}</legend>
                        <p className="hm-wizard-hint">{t('home.budgetHint')}</p>
                        <Input
                          value={intake.budget}
                          onChange={(e) => update('budget', e.target.value)}
                          placeholder={t('home.budgetPlaceholder')}
                          fullWidth
                        />
                        <div className="hm-budget-pills">
                          {(
                            [
                              ['', t('home.budgetFlexible')],
                              ['50', t('home.budgetUnder50')],
                              ['100', t('home.budgetUnder150')],
                              ['250+', t('home.budgetOver150')],
                            ] as const
                          ).map(([val, label]) => (
                            <button
                              key={label}
                              type="button"
                              className={`hm-budget-pill ${intake.budget === val ? 'is-active' : ''}`}
                              onClick={() => update('budget', val)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    )}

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
                    )}

                    <div className="hm-wizard-actions">
                      <Button type="button" variant="ghost" onPress={onBack} isDisabled={loading}>
                        {step === 1 ? t('home.changeMode') : t('home.back')}
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        isDisabled={!canContinue() || loading}
                        className="wizard-submit"
                      >
                        {loading
                          ? t('home.finding')
                          : step === TOTAL_STEPS
                            ? t('home.find')
                            : t('home.next')}
                        {!loading && <ArrowRight size={18} />}
                      </Button>
                    </div>
                  </form>
                </div>
              )}

              {/* Matching Results Step 8 */}
              {step === 8 && (
                <div className="hm-wizard-card hm-results-container">
                  <div className="hm-results-top">
                    <div>
                      <h3 className="hm-results-heading">{resultMessage || t('home.results')}</h3>
                      <p className="hm-wizard-hint" style={{ margin: '4px 0 0' }}>
                        {t('home.based')}
                        {engine === 'gemini' ? ` · ${t('home.ai')}` : null}
                        {engine === 'heuristic' ? ` · ${t('home.basic')}` : null}.
                      </p>
                    </div>

                    <div className="hm-wizard-actions match-toolbar" style={{ margin: 0, padding: 0, border: 'none' }}>
                      <Button type="button" variant="outline" onPress={onBack}>
                        {t('home.edit')}
                      </Button>
                      <Button type="button" variant="ghost" onPress={resetAll}>
                        {t('home.restart')}
                      </Button>
                    </div>
                  </div>

                  {!matches || matches.length === 0 ? (
                    <p className="muted home-services-status">{t('home.none')}</p>
                  ) : (
                    <ol className="match-list">
                      {matches.map((m, index) => (
                        <li key={`${m.source}-${m.id}`}>
                          <span className="match-rank">{index + 1}</span>
                          <div className="match-card-body">
                            <strong>{m.title}</strong>
                            <span className="match-title">
                              {m.categoryLabel}
                              {m.specialty ? ` · ${m.specialty}` : ''}
                            </span>
                            <ul className="match-meta">
                              <li>{m.location}</li>
                              <li>
                                {m.languages.length > 0
                                  ? m.languages.join(', ')
                                  : intake.language ? t(MATCH_LANGUAGE_KEYS[intake.language]) : ''}
                              </li>
                              {m.verified && <li className="match-verified">{t('home.verified')}</li>}
                              <li>{m.respondsWithin}</li>
                            </ul>
                            <p>{m.reason}</p>
                            {m.bio && <p className="match-bio">{m.bio}</p>}

                            <div className="provider-details">
                              <p className="provider-details-label">{t('home.provider')}</p>
                              <strong>{m.companyName || m.name}</strong>
                              <ul className="match-meta">
                                {m.providerRoleLabel && <li>{m.providerRoleLabel}</li>}
                                <li>
                                  ★ {m.ratingCount > 0 ? m.rating.toFixed(1) : '—'}
                                  {m.ratingCount > 0
                                    ? ` (${t('home.ratings', { count: m.ratingCount })})`
                                    : ` (${t('home.noRatings')})`}
                                </li>
                              </ul>
                            </div>

                            {m.source === 'service' ? (
                              <Link
                                to={servicePath({ id: m.id, title: m.title })}
                                className="ghost match-details-link"
                              >
                                {t('home.details')}
                              </Link>
                            ) : (
                              <Link
                                to={providerPath({ uid: m.providerUid, name: m.companyName || m.name })}
                                className="ghost match-details-link"
                              >
                                {t('home.profile')}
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
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
              </div>
            )}
          </div>

          <aside className="kh-topics" aria-labelledby="kh-topics-title">
            <h2 id="kh-topics-title">{t('kh.home.topicsTitle')}</h2>
            <p className="kh-topics-sub">{t('kh.home.topicsSub')}</p>
            <ul>
              {HERO_TOPICS.map((topic) => (
                <li key={topic.label}>
                  <Link to={topicHref(topic)}>
                    {t(topic.label)} <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </section>

        <section id="categories" className="kh-band" aria-labelledby="categories-heading">
          <div className="kh-container kh-section">
            <div className="kh-cat-head">
              <div>
                <h2 id="categories-heading" className="kh-h2">{t('kh.home.catTitle')}</h2>
                <p className="kh-lead-muted">{t('kh.home.catLead')}</p>
              </div>
              <Link className="kh-cat-all" to={routePath('professions')}>
                {t('kh.home.catAll')}
              </Link>
            </div>

            {catalogError && categories.length === 0 ? (
              <p className="error" role="alert" style={{ marginBottom: 16 }}>
                {catalogError}
              </p>
            ) : null}

            <div className="kh-cat-grid">
              {PROFESSION_TAXONOMY.slice(0, VISIBLE_CATEGORY_COUNT).map((group) => {
                const Icon = PROFESSION_GROUP_ICONS[group.id] ?? CATEGORY_ICONS[group.categorySlug] ?? BriefcaseBusiness
                return (
                  <Link key={group.id} to={professionGroupHref(group)} className="kh-cat">
                    <Icon size={26} strokeWidth={1.6} aria-hidden />
                    <h3>{group.title[locale]}</h3>
                    <p>{group.examples[locale]}</p>
                  </Link>
                )
              })}
              <Link to={routePath('professions')} className="kh-cat kh-cat-more">
                <h3>{t('kh.home.catMore')}</h3>
                <p>{t('kh.home.catMoreText')}</p>
                <span className="kh-cat-go">{t('kh.home.catMoreGo')}</span>
              </Link>
            </div>
          </div>
        </section>

        <section id="how" className="kh-how" aria-labelledby="how-heading">
          <div className="kh-container kh-section">
            <div className="kh-how-head">
              <h2 id="how-heading" className="kh-h2">{t('kh.home.howTitle')}</h2>
              <p className="kh-lead-muted">{t('home.howLead')}</p>
            </div>
            <ol className="kh-steps">
              {HOW_STEPS.map((item, index) => (
                <li key={item.title}>
                  <span className="kh-step-n">{t('kh.home.stepLabel', { n: index + 1 })}</span>
                  <h3>{t(item.title)}</h3>
                  <p>{t(item.text)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="trust" className="kh-trust" aria-label={t('kh.home.trustLabel')}>
          <div className="kh-container">
            {TRUST_POINTS.map((item) => (
              <div key={item.title}>
                <h3>{t(item.title)}</h3>
                <p>{t(item.text)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="kh-container kh-section">
          <div className="kh-cta-pair">
            <div className="kh-cta kh-cta-light">
              <h2>{t('kh.home.cta1Title')}</h2>
              <p>{t('kh.home.cta1Text')}</p>
              <Link className="kh-btn kh-btn-outline" to={routePath('aiAssistant')}>
                {t('kh.home.cta1Btn')}
              </Link>
            </div>
            <div className="kh-cta kh-cta-dark kh-provider-cta" id="providers">
              <span className="kh-cta-kicker">{t('kh.nav.forProviders')}</span>
              <h2>{t('kh.home.cta2Title')}</h2>
              <p>{t('kh.home.cta2Text')}</p>
              <Link className="kh-btn kh-btn-light" to={routePath('plans')}>
                {t('kh.home.cta2Btn')}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
