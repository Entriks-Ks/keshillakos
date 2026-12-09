import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Briefcase,
  Building2,
  Calculator,
  ChartNoAxesCombined,
  Compass,
  Grid2x2,
  HeartPulse,
  MessageCircle,
  Search,
  Scale,
  Sparkles,
  FileCheck2,
  type LucideIcon,
} from 'lucide-react'
import { fetchCategories, fetchSubcategories, type CatalogCategory, type CatalogSubcategory } from '../api/catalog'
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

/* =========================================================================
   Hooks për scroll-reveal
   ========================================================================= */
function useInView<T extends HTMLElement>(options?: IntersectionObserverInit) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -60px 0px', ...options },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [options])

  return { ref, inView }
}

const TOTAL_STEPS = 7

const MATCH_LANGUAGE_KEYS: Record<MatchIntake['language'], string> = {
  Albanian: 'home.albanian',
  German: 'home.german',
  English: 'home.english',
}

/* =========================================================================
   Të dhëna statike (kategoritë, hapat, trust)
   ========================================================================= */
type CategoryCard = {
  id: string
  icon: LucideIcon
  title: string
  description: string
  categorySlug: string
  query: string
  photo: string
}

const CATEGORY_CARDS: CategoryCard[] = [
  {
    id: 'law',
    icon: Scale,
    title: 'Ligji',
    description: 'Avokatë për familje, punë, biznes, pronë dhe çështje penale.',
    categorySlug: 'legal-services',
    query: 'avokat',
    photo:
      'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=320&h=180&auto=format&fit=crop&q=62',
  },
  {
    id: 'notary',
    icon: FileCheck2,
    title: 'Noterët',
    description: 'Vërtetime, kontrata, trashëgimi dhe autorizime.',
    categorySlug: 'legal-services',
    query: 'noter',
    photo:
      'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?w=320&h=180&auto=format&fit=crop&q=62',
  },
  {
    id: 'tax',
    icon: Calculator,
    title: 'Tatime & Kontabilitet',
    description: 'Këshillim tatimor, kontabilitet, paga dhe deklarime.',
    categorySlug: 'accounting-and-business',
    query: 'kontabilitet',
    photo:
      'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=320&h=180&auto=format&fit=crop&q=62',
  },
  {
    id: 'finance',
    icon: ChartNoAxesCombined,
    title: 'Financa & Pensione',
    description: 'Kredi, sigurime, investime dhe planifikim financiar.',
    categorySlug: 'finance-and-insurance',
    query: 'financë',
    photo:
      'https://images.unsplash.com/photo-1554224154-26032ffc0d07?w=320&h=180&auto=format&fit=crop&q=62',
  },
  {
    id: 'formation',
    icon: Building2,
    title: 'Themelimi i Biznesit',
    description: 'Regjistrim biznesi, forma juridike dhe financim.',
    categorySlug: 'accounting-and-business',
    query: 'themelim biznesi',
    photo:
      'https://images.unsplash.com/photo-1497366216548-37526070297c?w=320&h=180&auto=format&fit=crop&q=62',
  },
  {
    id: 'management',
    icon: Briefcase,
    title: 'Konsulencë Menaxheriale',
    description: 'Strategji, organizim, shitje dhe transformim digjital.',
    categorySlug: 'accounting-and-business',
    query: 'konsulencë',
    photo:
      'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=320&h=180&auto=format&fit=crop&q=62',
  },
  {
    id: 'health',
    icon: HeartPulse,
    title: 'Shëndet & Ushqyerje',
    description: 'Nutricionistë, trajnerë fitnesi dhe këshilltarë shëndetësorë.',
    categorySlug: 'fitness-and-wellness',
    query: 'nutricionist',
    photo:
      'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=320&h=180&auto=format&fit=crop&q=62',
  },
]

const HOW_STEPS = [
  {
    num: '01',
    title: 'Zgjidh çështjen tënde',
    text: 'Kërko drejtpërdrejt shërbimin që të nevojitet ose përshkruaj problemin.',
  },
  {
    num: '02',
    title: 'Krahaso profesionistët',
    text: 'Shiko kualifikimet, shërbimet, tarifat dhe vlerësimet në një vend.',
  },
  {
    num: '03',
    title: 'Kontakto ose rezervo termin',
    text: 'Dërgo një mesazh ose rezervo një termin. Ti vendos kur dhe me kë komunikon.',
  },
]

const TRUST_POINTS = [
  {
    icon: BadgeCheck,
    title: 'Profesionistë të verifikuar',
    text: 'Verifikojmë kualifikimet dhe licencat kur ato kërkohen.',
  },
  {
    icon: Scale,
    title: 'Tarifat të dukshme paraprakisht',
    text: 'Shiko sa kushton shërbimi para se të rezervosh.',
  },
  {
    icon: Compass,
    title: 'Këshillim edhe nga diaspora',
    text: 'Gjej profesionistë që ofrojnë këshillim online, edhe kur ndodhesh jashtë Kosovës.',
  },
]

const COMMON_CONCERNS = [
  { label: 'Dua të hap një biznes.', query: 'themelim biznesi' },
  { label: 'Më duhet ndihmë me tatimet.', query: 'këshillim tatimor' },
  { label: 'Dua të legalizoj një dokument.', query: 'legalizim dokumenti' },
  { label: 'Dua këshillim financiar.', query: 'këshillim financiar' },
  { label: 'Kam nevojë për këshillim biznesi.', query: 'këshillim biznesi' },
  { label: 'Dua të përmirësoj ushqyerjen.', query: 'nutricionist' },
]

/* =========================================================================
   Hero background — foto editoriale (Unsplash)
   ========================================================================= */
const HERO_PHOTO =
  'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=1920&q=70&auto=format&fit=crop'

/* =========================================================================
   Component
   ========================================================================= */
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
  const [matches, setMatches] = useState<MatchedExpert[] | null>(null)
  const [discoveryContext, setDiscoveryContext] = useState<{ categoryId?: string; subcategoryId?: string }>({})
  const [resultMessage, setResultMessage] = useState('')
  const [engine, setEngine] = useState('')
  const [categories, setCategories] = useState<CatalogCategory[]>([])
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [subcategoriesResult, setSubcategoriesResult] = useState<{
    categoryId: string
    items: CatalogSubcategory[]
    error: string
  }>({ categoryId: '', items: [], error: '' })
  const [catalogError, setCatalogError] = useState('')
  const [searchMode, setSearchMode] = useState<SearchMode>('browse')

  const matching = searchMode === 'guided'

  const categoriesReveal = useInView<HTMLDivElement>()
  const howReveal = useInView<HTMLDivElement>()
  const trustReveal = useInView<HTMLDivElement>()
  const ctaReveal = useInView<HTMLDivElement>()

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
        setSelectedCategoryId((previous) =>
          active.some((item) => item._id === previous) ? previous : active[0]?._id ?? '',
        )
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setCatalogError(getErrorMessage(err))
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!selectedCategoryId) return
    const controller = new AbortController()
    fetchSubcategories(selectedCategoryId, controller.signal)
      .then((items) =>
        setSubcategoriesResult({
          categoryId: selectedCategoryId,
          items: items
            .filter((item) => item.isActive)
            .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug)),
          error: '',
        }),
      )
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setSubcategoriesResult({ categoryId: selectedCategoryId, items: [], error: getErrorMessage(err) })
        }
      })
    return () => controller.abort()
  }, [selectedCategoryId])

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
      console.error(getErrorMessage(err))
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

  function categoryHref(card: CategoryCard) {
    const catalogCategory = categories.find((item) => item.slug === card.categorySlug)
    const search = new URLSearchParams({ q: card.query })
    if (catalogCategory) search.set('categoryId', catalogCategory._id)
    return routePath('services', { search })
  }

  function professionGroupHref(group: (typeof PROFESSION_TAXONOMY)[number]) {
    const catalogCategory = categories.find((category) => category.slug === group.categorySlug)
    const search = new URLSearchParams({ q: group.professions[0]?.query ?? group.title[locale] })
    if (catalogCategory) search.set('categoryId', catalogCategory._id)
    return routePath('services', { search })
  }

  function commonConcernHref(query: string) {
    return routePath('services', { search: new URLSearchParams({ q: query }).toString() })
  }

  return (
    <div className="kh-page kh-home kh-home-2025">
      <SiteNav />

      <main>
        {/* ============ HERO — me foto sfondi ============ */}
        <section ref={heroRef} className="kh-hero" aria-labelledby="kh-hero-heading">
          <div className="kh-hero-bg" aria-hidden>
            <img
              src={HERO_PHOTO}
              alt=""
              loading="eager"
              decoding="async"
              className="kh-hero-bg-img"
              fetchPriority="high"
            />
            <div className="kh-hero-bg-overlay" />
            <div className="kh-hero-bg-grid" />
          </div>

          <div className="kh-container kh-hero-inner">
            <div className="kh-hero-left">
              <p className="kh-hero-eyebrow kh-reveal kh-reveal--1">
                <span className="kh-eyebrow-dot" aria-hidden />
                {t('kh.home.heroEyebrow', { defaultValue: 'Platformë e pavarur për këshillim profesional' })}
              </p>

              <h1 id="kh-hero-heading" className="kh-hero-title kh-reveal kh-reveal--2">
                {t('kh.home.heroTitle', { defaultValue: 'Gjej këshillën e duhur.' })}
                <br />
                <span className="kh-hero-title-line2">
                  {t('kh.home.heroTitle2', { defaultValue: 'Për çdo çështje.' })}
                </span>
              </h1>

              <p className="kh-hero-sub kh-reveal kh-reveal--3">
                {t('kh.home.heroSub', {
                  defaultValue:
                    'Avokatë, noterë, këshilltarë tatimorë, financiarë dhe profesionistë të tjerë. Gjej ekspertin e duhur në Kosovë ose online, kudo që ndodhesh.',
                })}
              </p>

              {!matching && (
                <>
                  <form className="kh-search kh-reveal kh-reveal--4" role="search" onSubmit={onSearchSubmit}>
                    <div className="kh-search-field kh-search-field--what">
                      <label htmlFor="kh-search-what" className="kh-search-label">
                        {t('kh.home.whatLabel', { defaultValue: 'Çfarë të nevojitet?' })}
                      </label>
                      <input
                        id="kh-search-what"
                        ref={needInputRef}
                        type="text"
                        name="q"
                        value={intake.need}
                        onChange={(e) => update('need', e.target.value)}
                        placeholder={t('kh.home.searchPlaceholder', {
                          defaultValue: 'p.sh. Avokat, themelim biznesi, këshillim tatimor...',
                        })}
                        autoComplete="off"
                      />
                    </div>
                    <div className="kh-search-field kh-search-field--where">
                      <span className="kh-search-label">{t('kh.home.whereLabel', { defaultValue: 'Ku?' })}</span>
                      <LocationSelector
                        value={selectedLocation}
                        onChange={selectLocation}
                        disabled={locationLoading || locationSaving}
                        className="kh-location"
                      />
                    </div>
                    <button className="kh-search-submit" type="submit">
                      <Search size={16} aria-hidden />
                      <span>{t('kh.home.searchBtn', { defaultValue: 'Kërko profesionistë' })}</span>
                    </button>
                  </form>

                  {locationError && (
                    <p className="kh-error" role="alert">
                      {locationError}
                    </p>
                  )}

                  <p className="kh-hero-hint kh-reveal kh-reveal--5">
                    {t('kh.home.hintQ', { defaultValue: 'Nuk je i sigurt se kë të kërkosh?' })}{' '}
                    <button type="button" className="kh-link" onClick={startGuided}>
                      {t('kh.home.hintCta', { defaultValue: 'Përshkruaj çështjen tënde' })}
                      <ArrowRight size={14} aria-hidden />
                    </button>
                  </p>
                </>
              )}

              {matching && (
                <div className="kh-wizard">
                  <button type="button" className="kh-link kh-wizard-back" onClick={startBrowse}>
                    <ArrowRight size={14} style={{ transform: 'rotate(180deg)' }} aria-hidden />
                    {t('kh.home.backToSearch', { defaultValue: 'Kthehu te kërkimi' })}
                  </button>

                  {step <= TOTAL_STEPS && (
                    <div className="kh-wizard-card kh-wizard-card--enter">
                      <div className="kh-wizard-header">
                        <span className="kh-wizard-badge">
                          <Compass size={13} aria-hidden />
                          {t('home.wizardBadge', { defaultValue: 'Përputhje e guiduar' })}
                        </span>
                        <span className="kh-wizard-counter">
                          {step} / {TOTAL_STEPS}
                        </span>
                      </div>
                      <div className="kh-wizard-track" aria-hidden>
                        {Array.from({ length: TOTAL_STEPS }, (_, i) => i + 1).map((s) => (
                          <div
                            key={s}
                            className={`kh-wizard-seg ${s < step ? 'is-complete' : s === step ? 'is-active' : ''}`}
                          />
                        ))}
                      </div>

                      <form onSubmit={onNext} className="kh-wizard-body">
                        {step === 1 && (
                          <fieldset className="kh-wizard-field kh-fade-in">
                            <legend>{t('home.what', { defaultValue: 'Çfarë të nevojitet?' })}</legend>
                            <p className="kh-wizard-hint">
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
                          <fieldset className="kh-wizard-field kh-fade-in">
                            <legend>{t('home.who', { defaultValue: 'Për kë është këshilla?' })}</legend>
                            <div className="kh-wizard-choices">
                              <button
                                type="button"
                                className={`kh-wizard-choice ${intake.audience === 'individual' ? 'is-selected' : ''}`}
                                onClick={() => update('audience', 'individual')}
                              >
                                {t('home.individual', { defaultValue: 'Individ' })}
                              </button>
                              <button
                                type="button"
                                className={`kh-wizard-choice ${intake.audience === 'business' ? 'is-selected' : ''}`}
                                onClick={() => update('audience', 'business')}
                              >
                                {t('home.business', { defaultValue: 'Biznes' })}
                              </button>
                            </div>
                          </fieldset>
                        )}
                        {step === 3 && (
                          <fieldset className="kh-wizard-field kh-fade-in">
                            <legend>{t('home.where', { defaultValue: 'Ku ndodhesh?' })}</legend>
                            <LocationSelector
                              value={selectedLocation}
                              onChange={selectLocation}
                              disabled={locationLoading || locationSaving}
                            />
                          </fieldset>
                        )}
                        {step === 4 && (
                          <fieldset className="kh-wizard-field kh-fade-in">
                            <legend>{t('home.language', { defaultValue: 'Në çfarë gjuhe?' })}</legend>
                            <div className="kh-wizard-choices">
                              {(['Albanian', 'German', 'English'] as const).map((value) => (
                                <button
                                  key={value}
                                  type="button"
                                  className={`kh-wizard-choice ${intake.language === value ? 'is-selected' : ''}`}
                                  onClick={() => update('language', value)}
                                >
                                  {value}
                                </button>
                              ))}
                            </div>
                          </fieldset>
                        )}
                        {step === 5 && (
                          <fieldset className="kh-wizard-field kh-fade-in">
                            <legend>{t('home.urgent', { defaultValue: 'Sa urgjente është?' })}</legend>
                            <div className="kh-wizard-choices">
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
                                  className={`kh-wizard-choice ${intake.urgency === value ? 'is-selected' : ''}`}
                                  onClick={() => update('urgency', value)}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </fieldset>
                        )}
                        {step === 6 && (
                          <fieldset className="kh-wizard-field kh-fade-in">
                            <legend>{t('home.budget', { defaultValue: 'Buxheti (opsional)' })}</legend>
                            <input
                              value={intake.budget}
                              onChange={(e) => update('budget', e.target.value)}
                              placeholder={t('home.budgetPlaceholder', { defaultValue: 'p.sh. 50' })}
                            />
                          </fieldset>
                        )}
                        {step === 7 && (
                          <fieldset className="kh-wizard-field kh-fade-in">
                            <legend>{t('home.contact', { defaultValue: 'Si dëshiron të kontaktohesh?' })}</legend>
                            <div className="kh-wizard-choices">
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
                                  className={`kh-wizard-choice ${intake.contact === value ? 'is-selected' : ''}`}
                                  onClick={() => update('contact', value)}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </fieldset>
                        )}

                        <div className="kh-wizard-actions">
                          <button type="button" className="kh-btn kh-btn-ghost" onClick={onBack} disabled={loading}>
                            {step === 1
                              ? t('home.changeMode', { defaultValue: 'Ndrysho modalitetin' })
                              : t('home.back', { defaultValue: 'Kthehu' })}
                          </button>
                          <button type="submit" className="kh-btn kh-btn-primary" disabled={!canContinue() || loading}>
                            {loading ? (
                              <>
                                <span className="kh-spinner" aria-hidden />
                                {t('home.finding', { defaultValue: 'Duke kërkuar...' })}
                              </>
                            ) : step === TOTAL_STEPS ? (
                              t('home.find', { defaultValue: 'Gjej' })
                            ) : (
                              t('home.next', { defaultValue: 'Vazhdo' })
                            )}
                            {!loading && <ArrowRight size={16} />}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {step === 8 && (
                    <div className="kh-wizard-card kh-wizard-card--enter kh-wizard-results">
                      <h3 className="kh-wizard-results-title">
                        {resultMessage || t('home.results', { defaultValue: 'Rezultatet' })}
                      </h3>
                      <p className="kh-wizard-hint">
                        {t('home.based', { defaultValue: 'Bazuar në përshkrimin tënd' })}
                        {engine === 'gemini' ? ` · ${t('home.ai', { defaultValue: 'AI' })}` : null}.
                      </p>
                      {!matches || matches.length === 0 ? (
                        <p className="kh-muted">{t('home.none', { defaultValue: 'Asnjë profesionist nuk u gjet.' })}</p>
                      ) : (
                        <ol className="kh-match-list">
                          {matches.map((m, index) => (
                            <li key={`${m.source}-${m.id}`} className="kh-match-item">
                              <span className="kh-match-rank">{index + 1}</span>
                              <div className="kh-match-body">
                                <strong>{m.title}</strong>
                                <p className="kh-match-cat">
                                  {m.categoryLabel}
                                  {m.specialty ? ` · ${m.specialty}` : ''}
                                </p>
                                <ul className="kh-match-meta">
                                  <li>{m.location}</li>
                                  {m.languages.length > 0 && <li>{m.languages.join(', ')}</li>}
                                  {m.verified && <li>{t('home.verified', { defaultValue: 'I verifikuar' })}</li>}
                                  <li>{m.respondsWithin}</li>
                                </ul>
                                <p className="kh-match-reason">{m.reason}</p>
                                <div className="kh-match-provider">
                                  <p className="kh-match-provider-label">
                                    {t('home.provider', { defaultValue: 'Profesionisti' })}
                                  </p>
                                  <strong>{m.companyName || m.name}</strong>
                                </div>
                                {m.source === 'service' ? (
                                  <Link to={servicePath({ id: m.id, title: m.title })} className="kh-link">
                                    {t('home.details', { defaultValue: 'Detaje' })}
                                  </Link>
                                ) : (
                                  <Link
                                    to={providerPath({ uid: m.providerUid, name: m.companyName || m.name })}
                                    className="kh-link"
                                  >
                                    {t('home.profile', { defaultValue: 'Profili' })}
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

            {!matching && (
              <aside className="kh-hero-right kh-reveal kh-reveal--3" aria-labelledby="kh-concerns-heading">
                <h2 id="kh-concerns-heading" className="kh-concerns-title">
                  {t('kh.home.concernsTitle', { defaultValue: 'Çështjet më të kërkuara' })}
                </h2>
                <ul className="kh-concerns">
                  {COMMON_CONCERNS.map((item, i) => (
                    <li key={item.query} style={{ animationDelay: `${i * 40 + 200}ms` }} className="kh-concern-item">
                      <Link to={commonConcernHref(item.query)} className="kh-concern-link">
                        <span>{item.label}</span>
                        <ArrowUpRight size={16} aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </aside>
            )}
          </div>
        </section>

        {/* ============ CATEGORIES ============ */}
        <section id="categories" className="kh-section kh-section-categories" aria-labelledby="categories-heading">
          <div ref={categoriesReveal.ref} className={`kh-container ${categoriesReveal.inView ? 'kh-in-view' : ''}`}>
            <div className="kh-section-head kh-stagger-item kh-stagger-item--1">
              <h2 id="categories-heading" className="kh-h2">
                {t('kh.home.catTitle', { defaultValue: 'Çfarë këshillimi po kërkon?' })}
              </h2>
              <p className="kh-sub">
                {t('kh.home.catLead', {
                  defaultValue:
                    'Nga çështjet juridike deri te financat dhe shëndeti. Gjej profesionistin që të nevojitet.',
                })}
              </p>
            </div>

            {catalogError && categories.length === 0 && (
              <p className="kh-error" role="alert">
                {catalogError}
              </p>
            )}

            <div className="kh-cat-grid">
              {CATEGORY_CARDS.map((card, index) => {
                const Icon = card.icon
                return (
                  <Link
                    key={card.id}
                    to={categoryHref(card)}
                    className="kh-cat-card kh-stagger-item"
                    style={{ transitionDelay: `${60 + index * 40}ms` }}
                  >
                    <div className="kh-cat-media" aria-hidden>
                      <img
                        src={card.photo}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        width={320}
                        height={180}
                        className="kh-cat-img"
                      />
                      <span className="kh-cat-icon">
                        <Icon size={18} strokeWidth={1.9} />
                      </span>
                    </div>
                    <div className="kh-cat-body">
                      <h3 className="kh-cat-title">{card.title}</h3>
                      <p className="kh-cat-desc">{card.description}</p>
                      <span className="kh-cat-arrow" aria-hidden>
                        <ArrowRight size={15} />
                      </span>
                    </div>
                  </Link>
                )
              })}

              <Link
                to={routePath('professions')}
                className="kh-cat-card kh-cat-card--more kh-stagger-item"
                style={{ transitionDelay: `${60 + CATEGORY_CARDS.length * 40}ms` }}
              >
                <div className="kh-cat-media kh-cat-media--more" aria-hidden>
                  <span className="kh-cat-icon kh-cat-icon--more">
                    <Grid2x2 size={20} strokeWidth={1.9} />
                  </span>
                </div>
                <div className="kh-cat-body">
                  <h3 className="kh-cat-title">Profesione të tjera</h3>
                  <p className="kh-cat-desc">Karrierë, arsim, patundshmëri dhe profesione të tjera.</p>
                  <span className="kh-cat-arrow" aria-hidden>
                    <ArrowRight size={15} />
                  </span>
                </div>
              </Link>
            </div>

            <div className="kh-cat-footer kh-stagger-item" style={{ transitionDelay: '360ms' }}>
              <Link to={routePath('professions')} className="kh-link kh-link-strong">
                Shiko të gjitha profesionet A–Z <ArrowRight size={15} aria-hidden />
              </Link>
            </div>
          </div>
        </section>

        {/* ============ HOW IT WORKS ============ */}
        <section id="how" className="kh-section kh-section-how" aria-labelledby="how-heading">
          <div ref={howReveal.ref} className={`kh-container ${howReveal.inView ? 'kh-in-view' : ''}`}>
            <div className="kh-section-head kh-stagger-item kh-stagger-item--1">
              <h2 id="how-heading" className="kh-h2">
                Si funksionon Keshillohu?
              </h2>
            </div>
            <ol className="kh-steps">
              {HOW_STEPS.map((item, i) => (
                <li
                  key={item.num}
                  className="kh-step kh-stagger-item"
                  style={{ transitionDelay: `${60 + i * 80}ms` }}
                >
                  <span className="kh-step-num">{item.num}</span>
                  <h3 className="kh-step-title">{item.title}</h3>
                  <p className="kh-step-text">{item.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ============ TRUST ============ */}
        <section id="trust" className="kh-section kh-section-trust" aria-labelledby="trust-heading">
          <div ref={trustReveal.ref} className={`kh-container ${trustReveal.inView ? 'kh-in-view' : ''}`}>
            <h2 id="trust-heading" className="kh-visually-hidden">
              Pse të besosh Keshillohu
            </h2>
            <div className="kh-trust-grid">
              {TRUST_POINTS.map((item, i) => {
                const Icon = item.icon
                return (
                  <div
                    key={item.title}
                    className="kh-trust-card kh-stagger-item"
                    style={{ transitionDelay: `${60 + i * 80}ms` }}
                  >
                    <span className="kh-trust-icon" aria-hidden>
                      <Icon size={22} strokeWidth={1.75} />
                    </span>
                    <h3 className="kh-trust-title">{item.title}</h3>
                    <p className="kh-trust-text">{item.text}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* ============ CTA PAIR ============ */}
        <section className="kh-section kh-section-cta" aria-label="Veprime">
          <div ref={ctaReveal.ref} className={`kh-container ${ctaReveal.inView ? 'kh-in-view' : ''}`}>
            <div className="kh-cta-pair">
              <div className="kh-cta kh-cta-light kh-stagger-item" style={{ transitionDelay: '60ms' }}>
                <span className="kh-cta-kicker">
                  <Sparkles size={14} aria-hidden /> {t('kh.home.aiKicker', { defaultValue: 'Asistent AI' })}
                </span>
                <h2 className="kh-cta-title">Ke një pyetje? Fillo këtu.</h2>
                <p className="kh-cta-text">
                  Asistenti ynë të ndihmon të kuptosh çështjen tënde dhe të gjesh llojin e duhur të profesionistit.
                </p>
                <Link to={routePath('aiAssistant')} className="kh-btn kh-btn-secondary">
                  <MessageCircle size={16} aria-hidden />
                  Bëj një pyetje
                </Link>
              </div>
              <div className="kh-cta kh-cta-dark kh-stagger-item" style={{ transitionDelay: '140ms' }}>
                <span className="kh-cta-kicker">
                  <Briefcase size={14} aria-hidden /> {t('kh.nav.forProviders', { defaultValue: 'Për profesionistët' })}
                </span>
                <h2 className="kh-cta-title">Je profesionist? Bëhu pjesë e Keshillohu.</h2>
                <p className="kh-cta-text">
                  Prezanto shërbimet e tua, krijo profilin profesional dhe prano kërkesa nga klientët në Kosovë dhe
                  diasporë.
                </p>
                <Link to={routePath('plans')} className="kh-btn kh-btn-primary">
                  Krijo profilin tënd
                  <ArrowRight size={16} />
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