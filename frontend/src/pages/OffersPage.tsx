import KeshillaPagination from '../components/KeshillaPagination'
import { emptyPagination, type PaginationMeta } from '../api/pagination'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, SearchField, Tabs, ToggleButton } from '@heroui/react'
import {
  AlertCircle,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  SearchX,
  SlidersHorizontal,
  Star,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { BottomSheet, BottomSheetBody, BottomSheetFooter, BottomSheetHeader } from '../components/BottomSheet'
import {
  fetchCategories,
  fetchSubcategories,
  type CatalogCategory,
  type CatalogSubcategory,
} from '../api/catalog'
import { fetchMarketplaceProviders, type ExpertResult, type MarketplaceProvider } from '../api/providerProfiles'
import { fetchActiveServices, type ServiceItem } from '../api/services'
import CompanyCard from '../components/CompanyCard'
import ExpertCard, { DirectoryExpertCard } from '../components/ExpertCard'
import LocationSelector from '../components/LocationSelector'
import { fetchCities, fetchCountries, type LocationSelection } from '../api/locations'
import { CardSkeleton } from '../components/ProviderCardParts'
import ServiceOfferCard from '../components/ServiceOfferCard'
import FilterSelect from '../components/FilterSelect'
import ExpertsMapSection from '../components/map/ExpertsMapSection'
import SiteFooter from '../components/SiteFooter'
import SiteNav from '../components/SiteNav'
import { useCatalogOptions } from '../hooks/useCatalogOptions'
import { useSavedLocation } from '../hooks/useSavedLocation'
import { catalogLanguage } from '../i18n'
import { getErrorMessage } from '../utils/errors'
import { withCategoryLabels } from '../utils/marketplaceProvider'
import { GUIDES } from '../data/guides'
import { KEEP_SCROLL_STATE, localeOfPath, localizedPath, routePath, type Locale } from '../routes/routeMap'
import { absoluteUrl, breadcrumbList, useJsonLd } from '../routes/jsonLd'
import { providerPath } from '../utils/publicPaths'
import {
  type DeliveryFilter,
  type MarketplaceFilters,
  type MarketplaceSort,
  type MarketplaceTab,
  type VerificationFilter,
} from '../utils/serviceDiscovery'
import { CountUp } from './OffersShowcase'
import './OffersPage.css'
import '../styles/keshillohu-listing.css'
import './OffersModern.css'

const SORT_OPTIONS: Array<{ id: MarketplaceSort; label: string }> = [
  { id: 'relevance', label: 'offers.relevance' },
  { id: 'newest', label: 'offers.newest' },
  { id: 'rating', label: 'offers.rating' },
  { id: 'reviews', label: 'offers.reviews' },
]

const RATING_FILTERS = [
  { id: '', label: 'offers.all' },
  { id: '4', label: 'offers.stars4' },
  { id: '4.5', label: 'offers.stars45' },
]

const VISIBLE_CATEGORY_COUNT = 8

function catalogLabel(item: { name: { sq: string; en: string } }, language: 'sq' | 'en') {
  return item.name[language] || item.name.sq
}

const TABS: Array<{ id: MarketplaceTab; icon: LucideIcon }> = [
  { id: 'services', icon: BriefcaseBusiness },
  { id: 'companies', icon: Building2 },
  { id: 'experts', icon: UserRound },
]

function parseSort(value: string | null): MarketplaceSort {
  if (value === 'newest' || value === 'rating' || value === 'reviews' || value === 'relevance') return value
  return 'relevance'
}

function categoryKey(category: CatalogCategory) {
  return category.stableId || category.slug || category._id
}

function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="of-filter-section">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function ResultsState({
  icon: Icon,
  tone = 'neutral',
  title,
  text,
  action,
}: {
  icon: LucideIcon
  tone?: 'neutral' | 'danger'
  title: string
  text: string
  action?: ReactNode
}) {
  return (
    <div className={`of-state is-${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      <span className="of-state-icon" aria-hidden>
        <Icon size={22} />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      {action}
    </div>
  )
}

type ActiveChip = { key: string; label: string; clear: () => void }

/** One page behind three localised URLs: services (/sherbime), experts (/eksperte), companies (/kompani). */
export default function OffersPage({ tab: routeTab }: { tab: MarketplaceTab }) {
  const { t, i18n } = useTranslation()
  const namesLang = catalogLanguage(i18n.language)
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const locale: Locale = localeOfPath(location.pathname) ?? (i18n.language === 'en' || i18n.language === 'de' ? i18n.language : 'sq')
  const navigate = useNavigate()
  const { languages } = useCatalogOptions()
  const [providers, setProviders] = useState<MarketplaceProvider[]>([])
  const [expertOrder, setExpertOrder] = useState<ExpertResult[]>()
  const [services, setServices] = useState<ServiceItem[]>([])
  const [categories, setCategories] = useState<CatalogCategory[]>([])
  const [subcategories, setSubcategories] = useState<CatalogSubcategory[]>([])
  const [providersLoading, setProvidersLoading] = useState(true)
  const [providersError, setProvidersError] = useState('')
  const [servicesLoading, setServicesLoading] = useState(true)
  const [servicesError, setServicesError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [tab, setTab] = useState<MarketplaceTab>(routeTab)
  const [syncedRouteTab, setSyncedRouteTab] = useState(routeTab)
  if (routeTab !== syncedRouteTab) {
    setSyncedRouteTab(routeTab)
    setTab(routeTab)
  }
  const [sort, setSort] = useState<MarketplaceSort>(() => parseSort(searchParams.get('sort')))
  const [query, setQuery] = useState(searchParams.get('q') ?? '')
  const [debouncedQuery, setDebouncedQuery] = useState(query)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 300)
    return () => window.clearTimeout(timer)
  }, [query])
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') || 'all')
  const [subcategoryId, setSubcategoryId] = useState(searchParams.get('subcategoryId') || 'all')
  const urlFilters = JSON.stringify([searchParams.get('q'), searchParams.get('sort'), searchParams.get('categoryId'), searchParams.get('subcategoryId')])
  const [syncedUrlFilters, setSyncedUrlFilters] = useState(urlFilters)
  if (urlFilters !== syncedUrlFilters) {
    setSyncedUrlFilters(urlFilters)
    setQuery(searchParams.get('q') ?? '')
    setSort(parseSort(searchParams.get('sort')))
    setCategoryId(searchParams.get('categoryId') || 'all')
    setSubcategoryId(searchParams.get('subcategoryId') || 'all')
  }
  const [delivery, setDelivery] = useState<DeliveryFilter>('all')
  const [language, setLanguage] = useState('all')
  const [minRating, setMinRating] = useState('')
  const [verification, setVerification] = useState<VerificationFilter>('all')
  const [profession, setProfession] = useState<'all' | 'lawyer' | 'notary'>('all')
  // Lawyers vs notaries applies to the Experts tab only; law firms stay under Companies.
  const professionFilter = tab === 'experts' && profession !== 'all' ? profession : undefined
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [showAllCategories, setShowAllCategories] = useState(false)
  const { selectedLocation, changeLocation, locationLoading, locationSaving, locationError } = useSavedLocation()
  const cityId = selectedLocation?.city._id
  const [allCities, setAllCities] = useState<LocationSelection[]>([])
  useEffect(() => {
    const controller = new AbortController()
    fetchCountries(controller.signal)
      .then(async (countries) => {
        const active = countries.filter((country) => country.isActive).sort((x, y) => x.order - y.order)
        const groups = await Promise.all(active.map(async (country) => ({ country, cities: await fetchCities(country.slug, controller.signal) })))
        if (controller.signal.aborted) return
        setAllCities(groups.flatMap(({ country, cities }) => cities
          .filter((city) => city.isActive)
          .sort((x, y) => x.order - y.order)
          .map((city) => ({ city, country }))))
      })
      .catch(() => { /* The city links are optional. */ })
    return () => controller.abort()
  }, [])
  const otherCities = allCities.filter((item) => item.city._id !== selectedLocation?.city._id).slice(0, 8)
  const cityName = selectedLocation?.city.name.sq

  const selectedCategory = useMemo(
    () => categories.find((item) => item._id === categoryId || categoryKey(item) === categoryId) ?? null,
    [categories, categoryId],
  )
  const categoryFilterKey = selectedCategory ? categoryKey(selectedCategory) : categoryId
  // The 3D map shows every city at once, so it gets the listing's filters without the city.
  const mapKind: 'experts' | 'companies' = tab === 'companies' ? 'companies' : 'experts'
  const mapFilters = useMemo(() => ({
    tab: mapKind, q: debouncedQuery.trim() || undefined,
    categoryId: categoryFilterKey === 'all' ? undefined : categoryFilterKey,
    subcategoryId: subcategoryId === 'all' ? undefined : subcategoryId,
    delivery, language, minRating, verification, profession: professionFilter, includeDirectory: true,
  }), [mapKind, debouncedQuery, categoryFilterKey, subcategoryId, delivery, language, minRating, verification, professionFilter])
  const selectedSubcategory = useMemo(
    () => subcategories.find((item) => item._id === subcategoryId) ?? null,
    [subcategories, subcategoryId],
  )

  const filters: MarketplaceFilters = useMemo(() => ({
    query,
    categoryId: categoryFilterKey,
    subcategoryId,
    delivery,
    language,
    priceMin: '',
    priceMax: '',
    minRating,
    verification,
    availability: 'all',
  }), [query, categoryFilterKey, subcategoryId, delivery, language, minRating, verification])

  const limitFromUrl = Number(searchParams.get('limit') || 12)
  const limit = Number.isSafeInteger(limitFromUrl) && limitFromUrl > 0 ? Math.min(limitFromUrl, 100) : 12
  const pageFromUrl = Number(searchParams.get('page') || 1)
  const requestedPage = Number.isSafeInteger(pageFromUrl) && pageFromUrl > 0 ? pageFromUrl : 1
  const extraFiltersKey = JSON.stringify([delivery, language, minRating, verification, professionFilter, cityId, limit])
  const previousExtraFilters = useRef(extraFiltersKey)
  const filtersChanged = previousExtraFilters.current !== extraFiltersKey
    || query.trim() !== (searchParams.get('q') ?? '')
    || sort !== parseSort(searchParams.get('sort'))
    || tab !== routeTab
    || categoryId !== (searchParams.get('categoryId') || 'all')
    || subcategoryId !== (searchParams.get('subcategoryId') || 'all')
  const page = filtersChanged ? 1 : requestedPage
  const [pagination, setPagination] = useState<PaginationMeta>(emptyPagination)
  const [counts, setCounts] = useState({ services: 0, experts: 0, companies: 0 })
  function changePage(nextPage: number) {
    const next = new URLSearchParams(searchParams)
    if (nextPage > 1) next.set('page', String(nextPage)); else next.delete('page')
    setSearchParams(next)
  }

  useEffect(() => {
    let cancelled = false
    fetchCategories()
      .then((items) => {
        if (!cancelled) {
          setCategories(items.filter((item) => item.isActive).sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug)))
        }
      })
      .catch(() => {
        if (!cancelled) setCategories([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const catalogCategoryId = selectedCategory?._id
    if (!catalogCategoryId) {
      setSubcategories([])
      return
    }
    let cancelled = false
    fetchSubcategories(catalogCategoryId)
      .then((items) => {
        if (!cancelled) {
          setSubcategories(items.filter((item) => item.isActive).sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug)))
        }
      })
      .catch(() => {
        if (!cancelled) setSubcategories([])
      })
    return () => {
      cancelled = true
    }
  }, [selectedCategory?._id])

  useEffect(() => {
    if (locationLoading || query !== debouncedQuery) return
    const controller = new AbortController()
    const request = { cityId, page, limit, tab, q: query.trim() || undefined,
      categoryId: categoryFilterKey === 'all' ? undefined : categoryFilterKey,
      subcategoryId: subcategoryId === 'all' ? undefined : subcategoryId,
      delivery, language, minRating, verification, profession: professionFilter, sort }
    if (tab === 'services') { setServicesLoading(true); setServicesError('') }
    else { setProvidersLoading(true); setProvidersError('') }
    if (tab !== 'services') fetchMarketplaceProviders({ ...request, includeDirectory: true }, controller.signal)
      .then((providerItems) => {
        if (!controller.signal.aborted) {
          setProviders(providerItems)
          setExpertOrder(providerItems.expertOrder)
          setCounts((current) => ({ ...current, ...providerItems.counts }))
          setPagination(providerItems.pagination)
          if (providerItems.pagination.page !== page) changePage(providerItems.pagination.page)
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setProviders([])
        setExpertOrder(undefined)
        setProvidersError(getErrorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setProvidersLoading(false)
      })
    if (tab === 'services') fetchActiveServices(request, controller.signal)
      .then((serviceItems) => {
        if (!controller.signal.aborted) {
          setServices(serviceItems)
          setCounts((current) => ({ ...current, services: serviceItems.pagination.total }))
          setPagination(serviceItems.pagination)
          if (serviceItems.pagination.page !== page) changePage(serviceItems.pagination.page)
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setServices([])
        setServicesError(getErrorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setServicesLoading(false)
      })
    return () => controller.abort()
  }, [cityId, locationLoading, reloadKey, page, limit, filters, sort, tab, debouncedQuery, professionFilter])

  // Counts do not depend on page/limit/sort. Do not reload inactive rows on pagination.
  useEffect(() => {
    if (locationLoading || query !== debouncedQuery) return
    const controller = new AbortController()
    const request = { cityId, q: debouncedQuery.trim() || undefined,
      categoryId: categoryFilterKey === 'all' ? undefined : categoryFilterKey,
      subcategoryId: subcategoryId === 'all' ? undefined : subcategoryId,
      delivery, language, minRating, verification, profession: professionFilter, countsOnly: true }
    if (tab === 'services') {
      setProvidersLoading(true)
      void fetchMarketplaceProviders({ ...request, includeDirectory: true }, controller.signal)
        .then((items) => { if (!controller.signal.aborted) setCounts((current) => ({ ...current, ...items.counts })) })
        .catch(() => undefined)
        .finally(() => { if (!controller.signal.aborted) setProvidersLoading(false) })
    } else {
      setServicesLoading(true)
      void fetchActiveServices(request, controller.signal)
        .then((items) => { if (!controller.signal.aborted) setCounts((current) => ({ ...current, services: items.pagination.total })) })
        .catch(() => undefined)
        .finally(() => { if (!controller.signal.aborted) setServicesLoading(false) })
    }
    return () => controller.abort()
  }, [cityId, locationLoading, reloadKey, debouncedQuery, query, categoryFilterKey, subcategoryId, delivery, language, minRating, verification, tab, professionFilter])

  useEffect(() => {
    previousExtraFilters.current = extraFiltersKey
    const next = new URLSearchParams(searchParams)
    for (const key of ['tab', 'sort', 'q', 'categoryId', 'subcategoryId', 'page']) next.delete(key)
    if (page > 1) next.set('page', String(page))
    if (sort !== 'relevance') next.set('sort', sort)
    if (query.trim()) next.set('q', query.trim())
    if (categoryId !== 'all') next.set('categoryId', categoryId)
    if (subcategoryId !== 'all') next.set('subcategoryId', subcategoryId)
    if (query.trim() || categoryId !== 'all' || subcategoryId !== 'all') next.delete('approx')
    const upcoming = next.toString()
    if (tab !== routeTab) {
      // The tab is part of the localised path; switching keeps the filters and the scroll position.
      const pathname = localizedPath(tab, localeOfPath(location.pathname) ?? undefined)
      navigate({ pathname, search: upcoming ? `?${upcoming}` : '' }, { replace: true, state: KEEP_SCROLL_STATE })
      return
    }
    if (searchParams.toString() !== upcoming) setSearchParams(next, { replace: true })
  }, [tab, routeTab, sort, query, categoryId, subcategoryId, page, extraFiltersKey, searchParams, setSearchParams, location.pathname, navigate])

  const labeledProviders = useMemo(
    () => providers.map((provider) => withCategoryLabels(provider, categories)),
    [providers, categories],
  )
  const providersByUid = useMemo(
    () => new Map(providers.map((provider) => [provider.uid, provider])),
    [providers],
  )
  const filteredExperts = labeledProviders.filter((provider) => provider.providerType === 'individual')
  const filteredCompanies = labeledProviders.filter((provider) => provider.providerType === 'business')
  const filteredServices = services


  const loading = tab === 'services' ? servicesLoading : providersLoading
  const error = tab === 'services' ? servicesError : providersError
  const tabCounts: Record<MarketplaceTab, number | null> = {
    services: servicesLoading ? null : counts.services,
    companies: providersLoading ? null : counts.companies,
    experts: providersLoading ? null : counts.experts,
  }
  const resultCount = tabCounts[tab] ?? 0
  const offerKey = tab === 'services' ? 'Services' : tab === 'companies' ? 'Companies' : 'Experts'
  const copy = {
    placeholder: t(`offers.placeholder${offerKey}`),
    empty: t(`offers.empty${offerKey}`),
    error: t(`offers.error${offerKey}`),
  }
  const resultLabel = tab === 'companies'
    ? t('offers.nounCompany')
    : resultCount === 1
      ? t(tab === 'services' ? 'offers.nounService' : 'offers.nounExpert')
      : t(tab === 'services' ? 'offers.nounServices' : 'offers.nounExperts')

  const languageLabel = languages.find((item) => item.value === language)?.label ?? language
  const ratingLabel = minRating === '4' ? t('offers.stars4') : minRating === '4.5' ? t('offers.stars45') : ''

  const activeChips: ActiveChip[] = []
  if (query.trim()) activeChips.push({ key: 'q', label: `“${query.trim()}”`, clear: () => setQuery('') })
  if (selectedCategory) {
    activeChips.push({
      key: 'category',
      label: catalogLabel(selectedCategory, namesLang),
      clear: () => {
        setCategoryId('all')
        setSubcategoryId('all')
      },
    })
  }
  if (selectedSubcategory) {
    activeChips.push({ key: 'subcategory', label: catalogLabel(selectedSubcategory, namesLang), clear: () => setSubcategoryId('all') })
  }
  if (minRating && ratingLabel) activeChips.push({ key: 'rating', label: ratingLabel, clear: () => setMinRating('') })
  if (selectedLocation && cityName) activeChips.push({ key: 'city', label: cityName, clear: () => { void changeLocation(null) } })
  if (delivery !== 'all') {
    activeChips.push({ key: 'delivery', label: delivery === 'online' ? t('site.online') : t('offers.inPerson'), clear: () => setDelivery('all') })
  }
  if (language !== 'all') activeChips.push({ key: 'language', label: languageLabel, clear: () => setLanguage('all') })
  if (professionFilter) {
    activeChips.push({
      key: 'profession',
      label: t(professionFilter === 'notary' ? 'lawyerDirectory.professionNotaries' : 'lawyerDirectory.professionLawyers'),
      clear: () => setProfession('all'),
    })
  }
  if (verification === 'verified') {
    activeChips.push({ key: 'verified', label: t('offers.verified'), clear: () => setVerification('all') })
  }
  const hasActiveFilters = activeChips.length > 0
  const sheetFilterCount = activeChips.filter((chip) => chip.key !== 'q' && chip.key !== 'city').length

  const visibleCategories = useMemo(() => {
    if (showAllCategories || categories.length <= VISIBLE_CATEGORY_COUNT) return categories
    const head = categories.slice(0, VISIBLE_CATEGORY_COUNT)
    if (selectedCategory && !head.some((item) => item._id === selectedCategory._id)) return [...head, selectedCategory]
    return head
  }, [categories, showAllCategories, selectedCategory])

  function selectCategory(nextId: string) {
    setCategoryId(nextId)
    setSubcategoryId('all')
  }

  function clearFilters() {
    setQuery('')
    setCategoryId('all')
    setSubcategoryId('all')
    setDelivery('all')
    setLanguage('all')
    setMinRating('')
    setVerification('all')
    setProfession('all')
    if (selectedLocation) void changeLocation(null)
  }

  function onTabChange(key: string | number) {
    if (key === 'services' || key === 'experts' || key === 'companies') setTab(key)
  }

  const filterSections = (
    <>
      <FilterSection title={t('offers.category')}>
        <div className="of-chip-list">
          <ToggleButton
            className="of-chip"
            isSelected={!selectedCategory}
            onChange={() => selectCategory('all')}
          >
            {t('offers.all')}
          </ToggleButton>
          {visibleCategories.map((category) => (
            <ToggleButton
              key={category._id}
              className="of-chip"
              isSelected={selectedCategory?._id === category._id}
              onChange={(selected) => selectCategory(selected ? category._id : 'all')}
            >
              {catalogLabel(category, namesLang)}
            </ToggleButton>
          ))}
        </div>
        {categories.length > VISIBLE_CATEGORY_COUNT ? (
          <button type="button" className="of-link-btn" onClick={() => setShowAllCategories((value) => !value)}>
            {showAllCategories ? t('offers.showLess') : t('offers.showAll', { count: categories.length })}
          </button>
        ) : null}
      </FilterSection>

      {selectedCategory && subcategories.length > 0 ? (
        <FilterSection title={t('offers.subcategory')}>
          <div className="of-chip-list">
            <ToggleButton
              className="of-chip"
              isSelected={subcategoryId === 'all'}
              onChange={() => setSubcategoryId('all')}
            >
              {t('offers.all')}
            </ToggleButton>
            {subcategories.map((subcategory) => (
              <ToggleButton
                key={subcategory._id}
                className="of-chip"
                isSelected={subcategoryId === subcategory._id}
                onChange={(selected) => setSubcategoryId(selected ? subcategory._id : 'all')}
              >
                {catalogLabel(subcategory, namesLang)}
              </ToggleButton>
            ))}
          </div>
        </FilterSection>
      ) : null}

      <FilterSection title={t('offers.ratingTitle')}>
        <div className="of-chip-list">
          {RATING_FILTERS.map((item) => (
            <ToggleButton
              key={item.id || 'all'}
              className="of-chip"
              isSelected={minRating === item.id}
              onChange={() => setMinRating(item.id)}
            >
              {item.id ? <Star size={13} aria-hidden className="of-chip-star" /> : null}
              {t(item.label)}
            </ToggleButton>
          ))}
        </div>
      </FilterSection>

      <FilterSection title={t('offers.delivery')}>
        <div className="of-chip-list">
          <ToggleButton
            className="of-chip"
            isSelected={delivery === 'online'}
            onChange={(selected) => setDelivery(selected ? 'online' : 'all')}
          >
            {t('site.online')}
          </ToggleButton>
          <ToggleButton
            className="of-chip"
            isSelected={delivery === 'physical'}
            onChange={(selected) => setDelivery(selected ? 'physical' : 'all')}
          >
            {t('offers.inPerson')}
          </ToggleButton>
        </div>
      </FilterSection>

      {languages.length > 0 ? (
        <FilterSection title={t('offers.language')}>
          <div className="of-chip-list">
            {languages.map((item) => (
              <ToggleButton
                key={item.id}
                className="of-chip"
                isSelected={language === item.value}
                onChange={(selected) => setLanguage(selected ? item.value : 'all')}
              >
                {item.label}
              </ToggleButton>
            ))}
          </div>
        </FilterSection>
      ) : null}

      {tab === 'experts' ? (
        <FilterSection title={t('lawyerDirectory.professionFilter')}>
          <div className="of-chip-list">
            {(['all', 'lawyer', 'notary'] as const).map((value) => (
              <ToggleButton
                key={value}
                className="of-chip"
                isSelected={profession === value}
                onChange={() => setProfession(value)}
              >
                {t(value === 'all' ? 'lawyerDirectory.professionAll' : value === 'notary' ? 'lawyerDirectory.professionNotaries' : 'lawyerDirectory.professionLawyers')}
              </ToggleButton>
            ))}
          </div>
        </FilterSection>
      ) : null}

      <FilterSection title={t('offers.trust')}>
        <ToggleButton
          className="of-chip is-wide"
          isSelected={verification === 'verified'}
          onChange={(selected) => setVerification(selected ? 'verified' : 'all')}
        >
          <BadgeCheck size={15} aria-hidden />
          {t('offers.verifiedOnly')}
        </ToggleButton>
      </FilterSection>
    </>
  )

  function renderResults(panel: MarketplaceTab) {
    if (loading) {
      return (
        <>
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </>
      )
    }
    if (error) {
      return (
        <ResultsState
          icon={AlertCircle}
          tone="danger"
          title={copy.error}
          text={error}
          action={(
            <Button variant="outline" onPress={() => setReloadKey((value) => value + 1)}>
              {t('offers.retry')}
            </Button>
          )}
        />
      )
    }
    if (resultCount === 0) {
      return (
        <ResultsState
          icon={SearchX}
          title={hasActiveFilters ? t('offers.noFilter') : t('offers.emptyTitle')}
          text={hasActiveFilters
            ? t('offers.noFilterText')
            : cityName
              ? t('offers.emptyCity')
              : copy.empty}
          action={hasActiveFilters ? (
            <Button variant="primary" onPress={clearFilters}>{t('offers.clearFilters')}</Button>
          ) : undefined}
        />
      )
    }
    if (panel === 'services') {
      return filteredServices.map((service) => (
        <ServiceOfferCard
          key={service.id}
          service={service}
          provider={providersByUid.get(service.provider?.uid || service.providerUid)}
        />
      ))
    }
    if (panel === 'experts') {
      if (expertOrder) {
        const byId = new Map(filteredExperts.map(provider => [provider.id, provider]))
        return expertOrder.map(item => {
          if (item.kind === 'directory') return <DirectoryExpertCard key={item.id} expert={item} />
          const provider = byId.get(item.id)
          return provider ? <ExpertCard key={item.id} provider={provider} /> : null
        })
      }
      return filteredExperts.map((provider) => <ExpertCard key={provider.id} provider={provider} />)
    }
    if (expertOrder) {
      const byId = new Map(filteredCompanies.map(provider => [provider.id, provider]))
      return expertOrder.map(item => {
        if (item.kind === 'directory') return <DirectoryExpertCard key={item.id} expert={item} />
        const provider = byId.get(item.id)
        return provider ? <CompanyCard key={item.id} provider={provider} /> : null
      })
    }
    return filteredCompanies.map((provider) => <CompanyCard key={provider.id} provider={provider} />)
  }


  useJsonLd('breadcrumbs', breadcrumbList([
    { name: t('kh.listing.home'), path: routePath('home') },
    ...(selectedCategory
      ? [{ name: t('offers.title'), path: routePath(tab) }, { name: catalogLabel(selectedCategory, namesLang) }]
      : [{ name: t('offers.title') }]),
  ]))
  const listedProviders = tab === 'experts' ? filteredExperts : tab === 'companies' ? filteredCompanies : []
  useJsonLd('list', !loading && listedProviders.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: selectedCategory ? catalogLabel(selectedCategory, namesLang) : t('offers.title'),
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: listedProviders.map((provider, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: absoluteUrl(providerPath(provider)),
        name: provider.name,
      })),
    },
  } : null)

  return (
    <div className="tt-shell of-marketplace kh-page kh-listing ofm">
      <SiteNav />

      <main className="of-page">
        <Tabs selectedKey={tab} onSelectionChange={onTabChange} className="of-tabs">
          <header className="of-head kh-l-head">
            <div className="kh-container">
              <nav className="kh-crumbs" aria-label={t('kh.listing.crumbs')}>
                <ol>
                  <li><Link to={routePath('home')}>{t('kh.listing.home')}</Link></li>
                  {selectedCategory ? (
                    <>
                      <li><Link to={routePath(tab)}>{t('offers.title')}</Link></li>
                      <li aria-current="page">{catalogLabel(selectedCategory, namesLang)}</li>
                    </>
                  ) : (
                    <li aria-current="page">{t('offers.title')}</li>
                  )}
                </ol>
              </nav>
              <h1 id="offers-heading">
                {selectedCategory ? catalogLabel(selectedCategory, namesLang) : t('offers.title')}
              </h1>
              <p className="kh-l-intro">{t('offers.lead')}</p>
              <div className="of-controls">
                <Tabs.ListContainer className="of-tabs-bar">
                  <Tabs.List aria-label={t('offers.kinds')}>
                    {TABS.map(({ id, icon: Icon }) => (
                      <Tabs.Tab key={id} id={id} className="of-tab">
                        <Icon size={16} aria-hidden className="of-tab-icon" />
                        {t(`offers.${id}`)}
                        {tabCounts[id] != null ? (
                          <span className="of-tab-count"><CountUp value={tabCounts[id] ?? 0} /></span>
                        ) : null}
                        <Tabs.Indicator className="of-tab-indicator" />
                      </Tabs.Tab>
                    ))}
                  </Tabs.List>
                </Tabs.ListContainer>

                <div className="of-search" role="search">
                  <SearchField
                    aria-label={t('offers.search')}
                    value={query}
                    onChange={setQuery}
                    fullWidth
                    className="of-search-field"
                  >
                    <SearchField.Group>
                      <SearchField.SearchIcon />
                      <SearchField.Input placeholder={copy.placeholder} />
                      <SearchField.ClearButton aria-label={t('offers.clearSearch')} />
                    </SearchField.Group>
                  </SearchField>
                  <div className="of-search-location">
                    <LocationSelector
                      value={selectedLocation}
                      onChange={(value) => { void changeLocation(value) }}
                      disabled={locationLoading || locationSaving}
                      className="of-location"
                    />
                  </div>
                  <Button variant="outline" className="of-filter-btn" onPress={() => setFiltersOpen(true)}>
                    <SlidersHorizontal size={16} aria-hidden />
                    <span className="of-filter-btn-label">{t('offers.filters')}</span>
                    {sheetFilterCount > 0 ? <span className="of-badge">{sheetFilterCount}</span> : null}
                  </Button>
                </div>
              </div>

              <div className="kh-filters" role="group" aria-label={t('offers.filters')}>
                <div className="kh-seg" role="group" aria-label={t('offers.delivery')}>
                  {([
                    ['all', t('kh.listing2.all')],
                    ['physical', t('kh.listing2.onSite')],
                    ['online', t('kh.listing2.online')],
                  ] as const).map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={delivery === value} onClick={() => setDelivery(value)}>
                      {label}
                    </button>
                  ))}
                </div>
                {categories.length > 0 ? (
                  <FilterSelect
                    label={t('kh.listing2.topic')}
                    value={selectedCategory?._id ?? 'all'}
                    onChange={selectCategory}
                    options={[
                      { value: 'all', label: t('kh.listing2.allTopics') },
                      ...categories.map((category) => ({ value: category._id, label: catalogLabel(category, namesLang) })),
                    ]}
                  />
                ) : null}
                {selectedCategory && subcategories.length > 0 ? (
                  <FilterSelect
                    label={t('offers.subcategory')}
                    value={subcategoryId}
                    onChange={setSubcategoryId}
                    options={[
                      { value: 'all', label: t('offers.all') },
                      ...subcategories.map((subcategory) => ({ value: subcategory._id, label: catalogLabel(subcategory, namesLang) })),
                    ]}
                  />
                ) : null}
                {tab === 'experts' || tab === 'companies' ? (
                  <FilterSelect
                    label={t('lawyerDirectory.professionFilter')}
                    value={profession}
                    onChange={(value) => setProfession(value === 'lawyer' || value === 'notary' ? value : 'all')}
                    options={[
                      { value: 'all', label: t('lawyerDirectory.professionAll') },
                      { value: 'lawyer', label: t('lawyerDirectory.professionLawyers') },
                      { value: 'notary', label: t('lawyerDirectory.professionNotaries') },
                    ]}
                  />
                ) : null}
                {languages.length > 0 ? (
                  <FilterSelect
                    label={t('kh.listing2.language')}
                    value={language}
                    onChange={setLanguage}
                    options={[
                      { value: 'all', label: t('kh.listing2.all') },
                      ...languages.map((item) => ({ value: item.value, label: item.label })),
                    ]}
                  />
                ) : null}
                <FilterSelect
                  label={t('kh.listing2.rating')}
                  value={minRating}
                  onChange={setMinRating}
                  options={RATING_FILTERS.map((item) => ({
                    value: item.id,
                    label: item.id ? t(item.label) : t('kh.listing2.anyRating'),
                  }))}
                />
                <label className="kh-chk">
                  <input
                    type="checkbox"
                    checked={verification === 'verified'}
                    onChange={(e) => setVerification(e.target.checked ? 'verified' : 'all')}
                  />
                  {t('kh.listing2.verifiedOnly')}
                </label>
                <FilterSelect
                  className="kh-fsel-sort"
                  label={t('kh.listing2.sort')}
                  value={sort}
                  onChange={(value) => setSort(value as MarketplaceSort)}
                  options={SORT_OPTIONS.map((item) => ({ value: item.id, label: t(item.label) }))}
                />
              </div>
            </div>
          </header>

          <div className="of-inner of-body">
            {tab === 'experts' || tab === 'companies' ? (
              <ExpertsMapSection
                kind={mapKind}
                filters={mapFilters}
                selectedCityId={cityId ?? null}
                onSelectCity={(id) => {
                  const next = id ? allCities.find((item) => item.city._id === id) ?? null : null
                  if (id && !next) return
                  void changeLocation(next)
                }}
              />
            ) : null}
            <div className="of-layout">

              <div className="of-results">
                {searchParams.get('approx') === '1' ? (
                  <p className="of-approx" role="status">{t('site.offers.approx')}</p>
                ) : null}
                <div className="of-results-head kh-count">
                  <p className="of-count" aria-live="polite">
                    {loading ? t('offers.searching') : (
                      <>
                        <strong><CountUp value={resultCount} /> {resultLabel}</strong>
                        {cityName ? ` ${t('offers.inCity', { city: cityName })}` : ''}
                        <span className="kh-muted"> · {t('kh.listing2.sortedBy', { sort: t(SORT_OPTIONS.find((item) => item.id === sort)?.label ?? '') })}</span>
                      </>
                    )}
                  </p>
                  <Link to={routePath('howItWorks')} className="kh-small">{t('kh.listing2.howSort')}</Link>
                </div>

                {hasActiveFilters ? (
                  <div className="of-active-chips" aria-label={t('offers.active')}>
                    {activeChips.map((chip) => (
                      <button
                        key={chip.key}
                        type="button"
                        className="of-active-chip"
                        onClick={chip.clear}
                        aria-label={t('site.offers.removeFilter', { label: chip.label })}
                      >
                        {chip.label}
                        <X size={13} aria-hidden />
                      </button>
                    ))}
                    <button type="button" className="of-link-btn" onClick={clearFilters}>
                      {t('offers.clearAll')}
                    </button>
                  </div>
                ) : null}

                {locationError ? <p className="of-inline-error" role="alert">{locationError}</p> : null}

                {TABS.map(({ id }) => (
                  <Tabs.Panel key={id} id={id} className="of-list">
                    {renderResults(id)}
                  </Tabs.Panel>
                ))}
                {!loading && !error ? <KeshillaPagination pagination={pagination} onPageChange={changePage} /> : null}

                <section className="kh-faq">
                  <h2 className="kh-h3">{t('kh.listing2.faqTitle', { topic: (selectedCategory ? catalogLabel(selectedCategory, namesLang) : t('offers.title')) })}</h2>
                  {[1, 2, 3, 4].map((n) => (
                    <details key={n} open={n === 1}>
                      <summary>{t(`kh.listing2.faq${n}q`)}</summary>
                      <p>{t(`kh.listing2.faq${n}a`)}</p>
                    </details>
                  ))}
                </section>

                {otherCities.length > 0 ? (
                  <section className="kh-near">
                    <h2 className="kh-h3">{t('kh.listing2.citiesTitle', { topic: (selectedCategory ? catalogLabel(selectedCategory, namesLang) : t('offers.title')) })}</h2>
                    <div className="kh-near-list">
                      {otherCities.map((item) => (
                        <button key={item.city._id} type="button" className="kh-tag" onClick={() => { void changeLocation(item); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
                          {item.city.name[namesLang] || item.city.name.sq}
                        </button>
                      ))}
                      {delivery !== 'online' ? (
                        <button type="button" className="kh-tag" onClick={() => setDelivery('online')}>{t('kh.listing2.onlineCity')}</button>
                      ) : null}
                    </div>
                  </section>
                ) : null}
              </div>

              <aside className="kh-l-side" aria-label={t('kh.listing2.guidesTitle')}>
                <div className="kh-card kh-aside-card">
                  <p className="kh-aside-title">{t('kh.listing2.guidesTitle')}</p>
                  {GUIDES.map((guide) => (
                    <Link key={guide.slug} className="kh-aside-row" to={routePath('guideDetail', { params: { slug: guide.slug } })}>
                      {guide.title[locale]}
                      <span>{t('kh.guides.readTime', { minutes: guide.readMinutes })} · {guide.lastCheckedFormatted[locale]}</span>
                    </Link>
                  ))}
                </div>
                <div className="kh-card kh-aside-card is-sand">
                  <p className="kh-aside-title">{t('kh.listing2.notSureTitle')}</p>
                  <p className="kh-small kh-aside-text">{t('kh.listing2.notSureText')}</p>
                  <Link className="kh-btn kh-btn-dark kh-btn-block" to={routePath('aiAssistant')}>
                    {t('kh.listing2.notSureBtn')}
                  </Link>
                </div>
              </aside>
            </div>
          </div>
        </Tabs>

        <BottomSheet open={filtersOpen} onOpenChange={setFiltersOpen} repositionInputs={false} className="of-drawer">
          <BottomSheetHeader title={t('offers.filters')} />
          <BottomSheetBody className="of-sheet-body">{filterSections}</BottomSheetBody>
          <BottomSheetFooter className="of-sheet-foot">
            {hasActiveFilters ? (
              <Button variant="ghost" onPress={clearFilters}>
                {t('offers.clear')}
              </Button>
            ) : null}
            <Button variant="primary" className="of-sheet-apply" onPress={() => setFiltersOpen(false)}>
              {t('site.offers.showResults', { count: resultCount, label: resultLabel })}
            </Button>
          </BottomSheetFooter>
        </BottomSheet>
      </main>

      <SiteFooter />
    </div>
  )
}
