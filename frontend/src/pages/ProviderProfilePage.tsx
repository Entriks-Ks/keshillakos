import { usePagination } from '../hooks/usePagination'
import KeshillaPagination from '../components/KeshillaPagination'
import { emptyPagination, type PaginationMeta } from '../api/pagination'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import i18n, { dateLocale, uiText } from '../i18n'
import { Button, buttonVariants, Card, Chip, Skeleton, toast, Tooltip } from '@heroui/react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Award,
  BadgeCheck,
  Briefcase,
  Building2,
  Check,
  Clock3,
  ExternalLink,
  Globe,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  Scale,
  Share2,
  Star,
  Users,
  Video,
} from 'lucide-react'
import { mediaUrl } from '../api/media'
import {
  fetchProviderSchedule,
  type AvailabilitySlot,
} from '../api/availability'
import {
  fetchProviderProfile,
  type PublicExpert,
  type PublicProvider,
  type PublicProviderProfile,
} from '../api/providers'
import type { MonthYear } from '../api/providerProfiles'
import type { ServiceItem } from '../api/services'
import type { MatchIntake } from '../api/match'
import { SOCIAL_LINK_KEYS, SOCIAL_LINK_LABELS } from '../api/socialLinks'
import BackButton from '../components/BackButton'
import ProfileAvatar from '../components/ProfileAvatar'
import ProfileCover from '../components/ProfileCover'
import ProviderReviews from '../components/ProviderReviews'
import SendRequestButton from '../components/SendRequestButton'
import SiteFooter from '../components/SiteFooter'
import { formatEuro } from '../utils/khFormat'
import { absoluteUrl, breadcrumbList, serviceTypeFor, useJsonLd } from '../routes/jsonLd'
import SiteNav from '../components/SiteNav'
import SocialIcon from '../components/SocialIcon'
import StartChatButton from '../components/StartChatButton'
import { isProviderVerified } from '../components/providerCardUtils'
import { humanLabels } from '../utils/displayLabels'
import { getErrorMessage } from '../utils/errors'
import { idFromPublicParam, providerPath, servicePath } from '../utils/publicPaths'
import { localeOfPath, routePath } from '../routes/routeMap'
import { usePageMeta } from '../routes/pageMeta'
import { formatServicePrice } from '../utils/serviceDiscovery'
import { marketplaceLink } from '../utils/siteNavMenu'
import { AiTrustBadge } from '../components/ai/AiTrustBadge'
import { AiTrustRecommendationsCard } from '../components/ai/AiTrustRecommendationsCard'
import { useAuth } from '../auth/AuthContext'
import { useCompareLawyers } from '../hooks/useCompareLawyers'
import './PublicProfile.css'
<<<<<<< Updated upstream
import '../styles/keshillohu-profile.css'
=======
>>>>>>> Stashed changes

function modeLabel(mode: 'online' | 'on_site') {
  if (mode === 'on_site') return uiText('Në vend', 'On site', 'Vor Ort')
  return 'Online'
}

function externalHref(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

function displayUrl(url: string) {
  return url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '')
}

function formatMonthYear(value?: MonthYear) {
  if (!value?.year) return ''
  return new Date(value.year, Math.max(0, (value.month || 1) - 1), 1)
    .toLocaleDateString(dateLocale(), { month: 'short', year: 'numeric' })
}

function formatPeriod(from?: MonthYear, to?: MonthYear, current?: boolean) {
  const start = formatMonthYear(from)
  const end = current ? uiText('Tani', 'Now', 'Jetzt') : formatMonthYear(to)
  return [start, end].filter(Boolean).join(' – ')
}

function yearsLabel(years: number) {
  return years === 1
    ? uiText('1 vit përvojë', '1 year of experience', '1 Jahr Erfahrung')
    : uiText(`${years} vite përvojë`, `${years} years of experience`, `${years} Jahre Erfahrung`)
}

function Section({
  title,
  meta,
  id,
  className,
  variant = 'block',
  children,
}: {
  title: string
  meta?: ReactNode
  id?: string
  className?: string
  variant?: 'block' | 'card'
  children: ReactNode
}) {
  return (
    <section className={`${variant === 'card' ? 'kh-card kh-side-card' : 'kh-block'}${className ? ` ${className}` : ''}`} id={id}>
      <div className="kh-block-head">
        <h2 className={variant === 'card' ? 'kh-side-title' : 'kh-h3'}>{title}</h2>
        {meta}
      </div>
      {children}
    </section>
  )
}

function ProfileSkeleton() {
  return (
    <div className="pp-layout" aria-hidden>
      <Card className="pp-card pp-hero">
        <div className="pp-hero-body">
          <Skeleton className="pp-avatar pp-skel-avatar" />
          <div className="pp-identity">
            <Skeleton className="pp-skel-line is-title" />
            <Skeleton className="pp-skel-line" />
            <Skeleton className="pp-skel-line is-short" />
          </div>
        </div>
      </Card>
      <div className="pp-grid">
        <div className="pp-main">
          {[0, 1].map((i) => (
            <Card key={i} className="pp-card">
              <Card.Content className="pp-card-body pp-skel-block">
                <Skeleton className="pp-skel-line is-short" />
                <Skeleton className="pp-skel-line is-wide" />
                <Skeleton className="pp-skel-line is-wide" />
                <Skeleton className="pp-skel-line" />
              </Card.Content>
            </Card>
          ))}
        </div>
        <div className="pp-side">
          <Card className="pp-card">
            <Card.Content className="pp-card-body pp-skel-block">
              <Skeleton className="pp-skel-line is-short" />
              <Skeleton className="pp-skel-line is-wide" />
              <Skeleton className="pp-skel-line" />
            </Card.Content>
          </Card>
        </div>
      </div>
    </div>
  )
}


export default function ProviderProfilePage() {
  const { user } = useAuth()
  const { t, i18n: ui } = useTranslation()
  void ui.language
  const { slug: param } = useParams<{ slug: string }>()
  const uid = idFromPublicParam(param)
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const parsePage = (value: string | null) => { const number = Number(value || 1); return Number.isSafeInteger(number) && number > 0 ? number : 1 }
  const page = parsePage(searchParams.get('page'))
  const expertsPage = parsePage(searchParams.get('expertsPage'))
  const [pagination, setPagination] = useState<PaginationMeta>(emptyPagination)
  const [expertsPagination, setExpertsPagination] = useState<PaginationMeta>(emptyPagination)
  function changePage(key: string, value: number) {
    setSearchParams((current) => { const next = new URLSearchParams(current); if (value > 1) next.set(key, String(value)); else next.delete(key); return next })
  }
  const [provider, setProvider] = useState<PublicProvider | null>(null)
  const [profile, setProfile] = useState<PublicProviderProfile | null>(null)
  const [services, setServices] = useState<ServiceItem[]>([])
  const [experts, setExperts] = useState<PublicExpert[]>([])
  const schedulePaging = usePagination(uid)
  const [schedule, setSchedule] = useState<AvailabilitySlot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('rreth')
  const { isLawyerSelected, toggleLawyer } = useCompareLawyers()
  const compared = uid ? isLawyerSelected(uid) : false

  useEffect(() => {
    if (!uid) {
      setError(i18n.t('detail.profileNotFound'))
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setError('')

    fetchProviderProfile(uid, { page, expertsPage, limit: 12 })
      .then((data) => {
        if (cancelled) return
        setProvider(data.provider)
        setProfile(data.profile)
        setServices(data.services)
        setPagination(data.pagination)
        setExpertsPagination(data.expertsPagination)
        if (data.pagination.page !== page || data.expertsPagination.page !== expertsPage) {
          setSearchParams((current) => {
            const next = new URLSearchParams(current)
            for (const [key, value] of [['page', data.pagination.page], ['expertsPage', data.expertsPagination.page]] as const) {
              if (value > 1) next.set(key, String(value)); else next.delete(key)
            }
            return next
          }, { replace: true })
        }
        setExperts(data.experts ?? [])
      })
      .catch((err) => {
        if (cancelled) return
        setProvider(null)
        setProfile(null)
        setServices([])
        setExperts([])
        setError(getErrorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [uid, page, expertsPage])

  useEffect(() => {
    if (!provider || provider.uid !== uid) return
    const canonical = providerPath(provider, localeOfPath(location.pathname) ?? undefined)
    if (location.pathname !== canonical) {
      navigate({ pathname: canonical, search: location.search, hash: location.hash }, { replace: true })
    }
  }, [provider, uid, location.pathname, location.search, location.hash, navigate])

  usePageMeta(provider && provider.uid === uid ? { title: provider.name, description: provider.headline || provider.bio } : null)

<<<<<<< Updated upstream
  useEffect(() => {
    if (loading || !provider) return
    const ids = ['rreth', 'sherbimet', 'ekspertet', 'verifikimi', 'vleresimet', 'vendndodhja']
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting)
        if (visible?.target.id) setActiveTab(visible.target.id)
      },
      { rootMargin: '-20% 0px -65% 0px' },
    )
    for (const id of ids) {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [loading, provider])

=======
>>>>>>> Stashed changes
  useEffect(() => {
    if (!provider?.uid) {
      setSchedule([])
      return
    }

    let cancelled = false
    fetchProviderSchedule(provider.uid, { page: schedulePaging.page, limit: 50 })
      .then((data) => {
        if (!cancelled) { setSchedule(data.slots); schedulePaging.receivePagination(data.pagination) }
      })
      .catch(() => {
        if (!cancelled) setSchedule([])
      })

    return () => {
      cancelled = true
    }
  }, [provider?.uid, schedulePaging.page])

  const isCompany = provider?.role === 'company'
  const displayLocation = profile?.location || provider?.location || ''
  const intakeDefaults: Pick<
    MatchIntake,
    'need' | 'location' | 'language' | 'urgency' | 'contact'
  > = {
    need: provider?.headline || uiText(`Këshillim me ${provider?.name || 'ofruesin'}`, `Advice with ${provider?.name || 'the provider'}`, `Beratung mit ${provider?.name || 'dem Anbieter'}`),
    location: displayLocation || 'Online',
    language: 'Albanian',
    urgency: 'flexible',
    contact: 'chat',
  }
  const gallery = services
    .flatMap((item) => (item.details?.photos || []).map((url) => mediaUrl(url)))
    .filter(Boolean)
    .slice(0, 8)

  // The schedule endpoint returns upcoming slots; show the first four open ones.
  const nextSlots = schedule
    .filter((slot) => slot.status === 'open')
    .sort((x, y) => +new Date(x.startAt) - +new Date(y.startAt))
    .slice(0, 4)
    .map((slot) => {
      const date = new Date(slot.startAt)
      return {
        id: slot.id,
        day: date.toLocaleDateString(dateLocale(ui.language), { weekday: 'short' }),
        time: date.toLocaleTimeString(dateLocale(ui.language), { hour: '2-digit', minute: '2-digit' }),
      }
    })

  const firstConsult = useMemo(() => {
    const priced = services
      .filter((service) => typeof service.priceFrom === 'number')
      .sort((x, y) => (x.priceFrom ?? 0) - (y.priceFrom ?? 0))[0]
    if (priced?.priceFrom != null) return { price: priced.priceFrom, minutes: priced.durationMinutes }
    const cardPrice = profile?.priceFrom
    return cardPrice != null ? { price: cardPrice, minutes: undefined } : null
  }, [services, profile])

  const backFallback = provider
    ? marketplaceLink(provider.role === 'company' ? 'companies' : 'experts').to
    : routePath('services')

  async function shareProfile() {
    const url = window.location.href
    const title = provider?.name || uiText('Profili', 'Profile', 'Profil')
    try {
      if (navigator.share) {
        await navigator.share({ title, url })
        return
      }
    } catch {
      return
    }
    await navigator.clipboard.writeText(url)
    toast.success(uiText('Linku i profilit u kopjua.', 'Profile link copied.', 'Profillink kopiert.'))
  }

  const specialties = profile
    ? humanLabels([...profile.specializations, ...profile.categoryLabels], profile.categories)
    : provider?.skills ?? []
  const name = profile?.name || provider?.name || ''
  const photo = profile?.photoUrl || provider?.profilePhoto
  const title = isCompany
    ? specialties[0] || provider?.headline || uiText('Kompani', 'Company', 'Unternehmen')
    : profile?.title?.trim() || provider?.headline || specialties[0] || uiText('Ekspert', 'Expert', 'Experte')
  const about = profile?.about || provider?.bio || ''
  const languages = profile?.languages.length ? profile.languages : provider?.languages ?? []
  const verified = profile ? isProviderVerified(profile) : false
  const phone = profile?.publicPhone?.trim()
  const email = profile?.publicEmail?.trim()
  const website = profile?.website?.trim()
  const socialEntries = SOCIAL_LINK_KEYS
    .map((key) => [key, profile?.socialLinks[key]?.trim() || ''] as const)
    .filter(([, url]) => url)
  const workExperience = profile?.workExperience ?? []
  const education = profile?.education ?? []
  const certifications = profile?.certifications ?? []

  const modes = profile?.modes ?? []
  const modeText = modes.includes('online') && modes.includes('on_site')
    ? t('kh.profile.modeBoth')
    : modes.includes('online') ? t('kh.profile.modeOnline') : modes.includes('on_site') ? t('kh.profile.modeOnSite') : ''
  const facts = [
    profile?.yearsOfExperience != null ? { label: t('kh.profile.factsExperience'), value: t('kh.profile.factsYears', { count: profile.yearsOfExperience }) } : null,
    isCompany && profile?.expertCount ? { label: t('kh.profile.factsTeam'), value: t('kh.profile.factsTeamCount', { count: profile.expertCount }) } : null,
    pagination.total ? { label: t('kh.profile.factsServices'), value: String(pagination.total) } : null,
    modeText ? { label: t('kh.profile.factsMode'), value: modeText } : null,
    provider && provider.ratingCount > 0 ? { label: t('kh.profile.factsRating'), value: `${provider.ratingAverage.toFixed(1)} ★ (${provider.ratingCount})` } : null,
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact))
  const isChecked = (value?: string) => value === 'verified' || value === 'approved'
  const checks = [
    { key: 'identity', title: t('kh.profile.checkIdentity'), text: t('kh.profile.checkIdentityText'), ok: isChecked(profile?.verification?.identity) },
    ...(isCompany ? [{ key: 'business', title: t('kh.profile.checkBusiness'), text: t('kh.profile.checkBusinessText'), ok: isChecked(profile?.verification?.business) }] : []),
    { key: 'qualification', title: t('kh.profile.checkQualification'), text: t('kh.profile.checkQualificationText'), ok: isChecked(profile?.verification?.qualification) },
  ]

  const profileUrl = provider ? absoluteUrl(providerPath({ uid: provider.uid, name })) : ''
  useJsonLd('provider', provider ? {
    '@context': 'https://schema.org',
    '@type': serviceTypeFor([...(profile?.categories ?? []), ...(profile?.categoryLabels ?? []), ...specialties]),
    '@id': `${profileUrl}#service`,
    name,
    url: profileUrl,
    ...(photo ? { image: absoluteUrl(mediaUrl(photo) || photo) } : {}),
    ...(about ? { description: about.slice(0, 300) } : {}),
    ...(displayLocation ? { address: { '@type': 'PostalAddress', addressLocality: displayLocation, addressCountry: 'XK' } } : {}),
    ...(languages.length ? { availableLanguage: languages } : {}),
    ...(firstConsult ? { priceRange: `${formatEuro(firstConsult.price)}+` } : {}),
    ...(provider.ratingCount > 0 ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: provider.ratingAverage.toFixed(1),
        reviewCount: provider.ratingCount,
      },
    } : {}),
    isPartOf: { '@id': `${window.location.origin}/#site` },
  } : null)
  useJsonLd('breadcrumbs', provider ? breadcrumbList([
    { name: uiText('Ballina', 'Home', 'Startseite'), path: routePath('home') },
    { name: isCompany ? uiText('Kompanitë', 'Companies', 'Unternehmen') : uiText('Ekspertët', 'Experts', 'Experten'), path: backFallback },
    { name },
  ]) : null)

  return (
    <div className="tt-shell pp-page kh-page">
      <SiteNav />
      <main className="pp">
        {loading || error ? (
        <div className="kh-container" style={{ paddingTop: 28, paddingBottom: 64 }}>
          <BackButton fallback={backFallback} />

          {loading ? <ProfileSkeleton /> : null}

          {!loading && error ? (
            <Card className="pp-card pp-missing">
              <Card.Content className="pp-card-body">
                <h1>{uiText('Profili nuk u gjet', 'Profile not found', 'Profil nicht gefunden')}</h1>
                <p>{error}</p>
                <Link className={buttonVariants({ variant: 'primary' })} to={routePath('services')}>
                  {uiText('Shiko ofertat', 'View offers', 'Angebote ansehen')}
                </Link>
              </Card.Content>
            </Card>
          ) : null}

        </div>
        ) : null}

          {!loading && provider ? (
<<<<<<< Updated upstream
            <article className="kh-profile">
              <div className="kh-p-head">
                <div className="kh-container">
                  <nav className="kh-crumbs" aria-label={uiText('Shtegu i navigimit', 'Breadcrumb', 'Brotkrümel')}>
                    <ol>
                      <li><Link to={routePath('home')}>{uiText('Ballina', 'Home', 'Startseite')}</Link></li>
                      <li><Link to={backFallback}>{isCompany ? uiText('Kompanitë', 'Companies', 'Unternehmen') : uiText('Ekspertët', 'Experts', 'Experten')}</Link></li>
                      <li aria-current="page">{name}</li>
                    </ol>
                  </nav>
                  <div className="kh-p-id">
                    <ProfileAvatar
                      src={photo}
                      seed={provider.uid}
                      alt={name}
                      size="fill"
                      fit={isCompany ? 'contain' : 'cover'}
                      className={`kh-p-avatar${isCompany ? ' is-company' : ''}`}
                    />
                    <div className="kh-p-txt">
=======
            <article className="pp-layout">
              <Card className="pp-card pp-hero">
                {/* The account's own cover, or its own default design: never a shared image. */}
                <ProfileCover src={cover} seed={provider.uid} className="pp-cover" />
                <div className="pp-hero-body has-cover">
                  <ProfileAvatar
                    src={photo}
                    seed={provider.uid}
                    alt={name}
                    size="fill"
                    fit={isCompany ? 'contain' : 'cover'}
                    className="pp-avatar"
                  />
                  <div className="pp-identity">
                    <div className="pp-name">
                      <h1>{name}</h1>
                      {provider.plan === 'pro' ? (
                        <Chip size="sm" variant="soft" color="accent">
                          <Chip.Label>Pro</Chip.Label>
                        </Chip>
                      ) : null}
>>>>>>> Stashed changes
                      {verified ? (
                        <span className="kh-verified">
                          <BadgeCheck size={18} aria-hidden />
                          {uiText('I verifikuar nga Keshillohu', 'Verified by Keshillohu', 'Von Keshillohu geprüft')}
                        </span>
                      ) : null}
                      <h1>
                        {name}
                        {provider.plan === 'pro' ? <span className="kh-p-pro">Pro</span> : null}
                      </h1>
                      <p className="kh-p-what">{title}</p>
                      <ul className="pp-meta kh-meta-row">
                      <li>
                        {isCompany ? <Building2 size={15} aria-hidden /> : <Briefcase size={15} aria-hidden />}
                        {isCompany ? uiText('Kompani', 'Company', 'Unternehmen') : uiText('Ekspert', 'Expert', 'Experte')}
                      </li>
                      {displayLocation ? <li><MapPin size={15} aria-hidden />{displayLocation}</li> : null}
                      {profile?.yearsOfExperience != null ? (
                        <li><Award size={15} aria-hidden />{yearsLabel(profile.yearsOfExperience)}</li>
                      ) : null}
                      {profile?.modes.length ? (
                        <li><Video size={15} aria-hidden />{profile.modes.map((mode) => modeLabel(mode)).join(' · ')}</li>
                      ) : null}
                      {isCompany && profile?.expertCount ? (
                        <li><Users size={15} aria-hidden />{profile.expertCount === 1 ? uiText('1 ekspert', '1 expert', '1 Experte') : uiText(`${profile.expertCount} ekspertë`, `${profile.expertCount} experts`, `${profile.expertCount} Experten`)}</li>
                      ) : null}
                      {!isCompany && profile?.companyName ? (
                        <li><Building2 size={15} aria-hidden />{profile.companyName}</li>
                      ) : null}
                      <li>
                        <a href="#vleresimet" className="pp-rating">
                          <Star size={15} aria-hidden className={provider.ratingCount > 0 ? 'is-filled' : undefined} />
                          {provider.ratingCount > 0
                            ? `${provider.ratingAverage.toFixed(1)} (${provider.ratingCount} ${provider.ratingCount === 1 ? uiText('vlerësim', 'rating', 'Bewertung') : uiText('vlerësime', 'ratings', 'Bewertungen')})`
                            : uiText('Ende pa vlerësime', 'No ratings yet', 'Noch keine Bewertungen')}
                        </a>
                      </li>
                      <li>
                        <AiTrustBadge providerUid={provider.uid} providerName={name} compact />
                      </li>
                    </ul>
                      {specialties.length ? (
                        <div className="kh-p-tags">
                          {specialties.map((item) => (
                            <span key={item} className="kh-tag">{item}</span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>

              <nav className="kh-subnav" aria-label={uiText('Seksionet', 'Sections', 'Abschnitte')}>
                <div className="kh-container">
                  <a href="#rreth" aria-current={activeTab === 'rreth' ? 'true' : undefined}>{t('kh.profile.overview')}</a>
                  <a href="#sherbimet" aria-current={activeTab === 'sherbimet' ? 'true' : undefined}>{t('kh.profile.services')}</a>
                  {experts.length > 0 ? <a href="#ekspertet" aria-current={activeTab === 'ekspertet' ? 'true' : undefined}>{t('kh.profile.team')}</a> : null}
                  <a href="#verifikimi" aria-current={activeTab === 'verifikimi' ? 'true' : undefined}>{t('kh.profile.verified')}</a>
                  <a href="#vleresimet" aria-current={activeTab === 'vleresimet' ? 'true' : undefined}>{t('kh.profile.reviews')}</a>
                  <a href="#vendndodhja" aria-current={activeTab === 'vendndodhja' ? 'true' : undefined}>{t('kh.profile.location')}</a>
                </div>
              </nav>

              <div className="kh-container">
                <AiTrustBadge
                  providerUid={provider.uid}
                  providerName={name}
                  className="pp-ai-trust-banner"
                />

                {user?.uid && provider?.uid && user.uid === provider.uid ? (
                  <AiTrustRecommendationsCard
                    providerUid={provider.uid}
                    isCompany={isCompany}
                    className="pp-ai-recs-owner"
                  />
                ) : null}

                <div className="kh-layout">
                  <aside className="kh-side">
                    <div className="kh-card kh-book">
                      {firstConsult ? (
                        <div className="kh-book-price">
                          <span>
                            {t('kh.profile.firstConsult')}
                            {firstConsult.minutes ? ` · ${firstConsult.minutes} Min.` : ''}
                          </span>
                          <strong>{formatEuro(firstConsult.price)}</strong>
                        </div>
                      ) : null}
                      <p className="kh-book-title">{t('kh.profile.nextSlots')}</p>
                      {nextSlots.length === 0 ? (
                        <p className="kh-book-empty">{t('kh.profile.noSlots')}</p>
                      ) : (
                        <div className="kh-slots">
                          {nextSlots.map((slot) => (
                            <span key={slot.id} className="kh-slot">
                              {slot.day}
                              <b>{slot.time}</b>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="kh-book-actions">
                    <SendRequestButton
                      providerUid={provider.uid}
                      providerName={provider.name}
                      intake={intakeDefaults}
                      compact
                      ctaLabel={t('kh.profile.request')}
                      guestLabel={uiText('Hyr për takim', 'Log in to book', 'Anmelden zum Buchen')}
                    />
                    <StartChatButton
                      providerUid={provider.uid}
                      providerName={provider.name}
                      hideGuestHint
                      label={t('kh.profile.message')}
                      className="pp-chat-btn"
                    />
                    <Tooltip delay={300}>
                      <Button
                        variant={compared ? 'primary' : 'outline'}
                        className="pp-compare-btn"
                        aria-label={compared ? uiText('Hiq nga krahasimi', 'Remove from compare', 'Aus Vergleich entfernen') : uiText('Krahaso këtë avokat', 'Compare this lawyer', 'Diesen Anwalt vergleichen')}
                        onPress={() => {
                          if (provider) {
                            toggleLawyer(provider.uid, {
                              name,
                              photoUrl: photo,
                              title,
                            })
                          }
                        }}
                      >
                        {compared ? <Check size={16} aria-hidden /> : <Scale size={16} aria-hidden />}
                        <span>{compared ? uiText('Në krahasim', 'In comparison', 'Im Vergleich') : uiText('Krahaso', 'Compare', 'Vergleichen')}</span>
                      </Button>
                      <Tooltip.Content placement="bottom">
                        {compared ? uiText('Hiq nga krahasimi', 'Remove from compare', 'Aus Vergleich entfernen') : uiText('Krahaso këtë avokat me të tjerë', 'Compare with other lawyers', 'Mit anderen Anwälten vergleichen')}
                      </Tooltip.Content>
                    </Tooltip>
                    <Tooltip delay={300}>
                      <Button isIconOnly variant="outline" aria-label={uiText('Ndaj profilin', 'Share profile', 'Profil teilen')} onPress={() => void shareProfile()}>
                        <Share2 size={17} />
                      </Button>
                      <Tooltip.Content placement="bottom">{uiText('Ndaj profilin', 'Share profile', 'Profil teilen')}</Tooltip.Content>
                    </Tooltip>
                      </div>
                      <div className="kh-assure">
                        <span><Check size={18} aria-hidden />{t('kh.profile.assure1')}</span>
                        <span><Check size={18} aria-hidden />{t('kh.profile.assure2')}</span>
                        <span><Check size={18} aria-hidden />{t('kh.profile.assure3')}</span>
                      </div>
                    </div>



                  {languages.length ? (
                    <Section variant="card" title={uiText('Gjuhët', 'Languages', 'Sprachen')}>
                      <div className="pp-chips">
                        {languages.map((language) => (
                          <Chip key={language} variant="soft">
                            <Chip.Label>{language}</Chip.Label>
                          </Chip>
                        ))}
                      </div>
                    </Section>
                  ) : null}

                  {socialEntries.length ? (
                    <Section variant="card" title={uiText('Rrjetet sociale', 'Social networks', 'Soziale Netzwerke')}>
                      <ul className="pp-social">
                        {socialEntries.map(([key, url]) => (
                          <li key={key}>
                            <a href={externalHref(url)} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LINK_LABELS[key]}>
                              <SocialIcon name={key} size={17} />
                              <span>{SOCIAL_LINK_LABELS[key]}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </Section>
                  ) : null}
                  </aside>

                  <div className="kh-main pp-main">
                  <Section id="rreth" title={isCompany ? uiText('Rreth nesh', 'About us', 'Über uns') : uiText('Rreth meje', 'About me', 'Über mich')}>
                    {about ? (
                      <p className="pp-about">{about}</p>
                    ) : (
                      <p className="pp-muted">{uiText('Ofruesi nuk ka shtuar ende një përshkrim.', 'The provider has not added a description yet.', 'Der Anbieter hat noch keine Beschreibung hinzugefügt.')}</p>
                    )}
                    {facts.length > 0 ? (
                      <dl className="kh-facts">
                        {facts.map((fact) => (
                          <div key={fact.label}>
                            <dt>{fact.label}</dt>
                            <dd>{fact.value}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                  </Section>

                  <Section
                    title={t('kh.profile.services')}
                    id="sherbimet"
                    meta={services.length ? <span className="pp-card-meta">{pagination.total}</span> : null}
                  >
                    {services.length ? (
                      <>
                        <table className="kh-price-table">
                          <thead>
                            <tr>
                              <th>{t('kh.profile.svc')}</th>
                              <th>{t('kh.profile.price')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {services.map((service) => (
                              <tr key={service.id}>
                                <td>
                                  <Link className="kh-svc" to={servicePath(service)}>{service.title}</Link>
                                  {service.description ? <div className="kh-svc-desc">{service.description}</div> : null}
                                  {service.durationMinutes ? <div className="kh-svc-meta">{service.durationMinutes} Min.</div> : null}
                                </td>
                                <td>{formatServicePrice(service)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <p className="kh-small kh-muted kh-table-note">{t('kh.profile.priceNote')}</p>
                      </>
                    ) : (
                      <p className="pp-muted">{uiText('Ky ofrues nuk ka ende shërbime të publikuara.', 'This provider has no published services yet.', 'Dieser Anbieter hat noch keine veröffentlichten Dienste.')}</p>
                    )}
                  <KeshillaPagination pagination={pagination} onPageChange={(value) => changePage("page", value)} />
                  </Section>

                  {workExperience.length ? (
                    <Section title={uiText('Përvoja e punës', 'Work experience', 'Berufserfahrung')}>
                      <ul className="pp-timeline">
                        {workExperience.map((entry, index) => (
                          <li key={`${entry.position}-${entry.organization}-${index}`}>
                            <span className="pp-timeline-icon"><Briefcase size={16} aria-hidden /></span>
                            <div>
                              <strong>{entry.position}</strong>
                              <span>{entry.organization}</span>
                              <small>{formatPeriod(entry.from, entry.to, entry.current)}</small>
                              {entry.description ? <p>{entry.description}</p> : null}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </Section>
                  ) : null}

                  {education.length ? (
                    <Section title={uiText('Arsimimi', 'Education', 'Ausbildung')}>
                      <ul className="pp-timeline">
                        {education.map((entry, index) => (
                          <li key={`${entry.institution}-${entry.degree}-${index}`}>
                            <span className="pp-timeline-icon"><GraduationCap size={16} aria-hidden /></span>
                            <div>
                              <strong>{entry.institution}</strong>
                              <span>{[entry.degree, entry.fieldOfStudy].filter(Boolean).join(' · ')}</span>
                              <small>{formatPeriod(entry.from, entry.to, entry.current)}</small>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </Section>
                  ) : null}

                  {certifications.length ? (
                    <Section title={uiText('Certifikimet', 'Certifications', 'Zertifikate')}>
                      <ul className="pp-timeline">
                        {certifications.map((entry, index) => (
                          <li key={`${entry.name}-${index}`}>
                            <span className="pp-timeline-icon"><Award size={16} aria-hidden /></span>
                            <div>
                              <strong>{entry.name}</strong>
                              <span>{[entry.issuer, entry.year].filter(Boolean).join(' · ')}</span>
                              {entry.credentialUrl ? (
                                <a href={externalHref(entry.credentialUrl)} target="_blank" rel="noopener noreferrer" className="pp-text-link">
                                  {uiText('Shiko certifikatën', 'View certificate', 'Zertifikat ansehen')}
                                  <ExternalLink size={13} aria-hidden />
                                </a>
                              ) : null}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </Section>
                  ) : null}

                  {experts.length > 0 ? (
                    <Section id="ekspertet" title={t('kh.profile.team')} meta={<span className="pp-card-meta">{expertsPagination.total}</span>}>
                      <ul className="pp-experts kh-team">
                        {experts.map((expert) => (
                          <li key={expert.uid}>
                            <Link to={providerPath(expert)} className="pp-person">
                              <ProfileAvatar src={expert.photoUrl} seed={expert.uid} alt="" size={44} />
                              <span>
                                <strong>{expert.name}</strong>
                                {expert.headline ? <small>{expert.headline}</small> : null}
                              </span>
                            </Link>
                            <div className="pp-person-actions">
                              <StartChatButton providerUid={expert.uid} providerName={expert.name} compact hideGuestHint label={uiText('Shkruaj', 'Message', 'Schreiben')} className="pp-chat-btn is-sm" />
                              <SendRequestButton
                                providerUid={expert.uid}
                                providerName={expert.name}
                                intake={{
                                  need: expert.headline || uiText(`Takim me ${expert.name}`, `Meeting with ${expert.name}`, `Termin mit ${expert.name}`),
                                  location: displayLocation || 'Online',
                                  language: 'Albanian',
                                  urgency: 'flexible',
                                  contact: 'chat',
                                }}
                                compact
                                ctaLabel={uiText('Cakto takim', 'Book a meeting', 'Termin buchen')}
                                guestLabel={uiText('Hyr për takim', 'Log in to book', 'Anmelden zum Buchen')}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                        <KeshillaPagination pagination={expertsPagination} onPageChange={(value) => changePage("expertsPage", value)} />
                    </Section>
                  ) : null}

                  {gallery.length > 0 ? (
                    <Section title={uiText('Galeria', 'Gallery', 'Galerie')}>
                      <div className="pp-gallery">
                        {gallery.map((src, index) => (
                          <img key={`${src}-${index}`} src={src} alt="" loading="lazy" />
                        ))}
                      </div>
                    </Section>
                  ) : null}

                  <Section id="verifikimi" title={t('kh.profile.verifiedTitle')}>
                    <ul className="kh-checklist">
                      {checks.map((check) => (
                        <li key={check.key} className={check.ok ? 'is-ok' : 'is-pending'}>
                          {check.ok ? <Check size={18} aria-hidden /> : <Clock3 size={18} aria-hidden />}
                          <div>
                            <strong>{check.title}</strong>
                            <span>{check.ok ? check.text : t('kh.profile.checkPending')}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <p className="kh-small kh-table-note"><Link to={routePath('howItWorks')}>{t('kh.profile.howWeCheck')}</Link></p>
                  </Section>

                  <section className="kh-block pp-reviews" id="vleresimet">
                      <ProviderReviews
                        providerUid={provider.uid}
                        providerName={provider.name}
                        initialAverage={provider.ratingAverage}
                        initialCount={provider.ratingCount}
                        onStatsChange={(stats) => {
                          setProvider((current) =>
                            current
                              ? { ...current, ratingAverage: stats.average, ratingCount: stats.count }
                              : current,
                          )
                        }}
                      />
                  </section>

                  <Section id="vendndodhja" title={t('kh.profile.locationTitle')}>
                    <div className="kh-location-grid">
                      <div className="kh-map" role="img" aria-label={displayLocation || name}>
                        <MapPin size={28} aria-hidden />
                      </div>
                      <div className="kh-location-info">
                        <p className="kh-location-name">{name}</p>
                        {displayLocation ? <p className="kh-muted">{displayLocation}</p> : null}
                        {modeText ? (
                          <>
                            <p className="kh-location-name">{t('kh.profile.reachable')}</p>
                            <p className="kh-muted">{modeText}</p>
                          </>
                        ) : null}
                        <ul className="pp-contact">
                        {phone ? (
                          <li>
                            <a href={`tel:${phone.replace(/\s+/g, '')}`}>
                              <span className="pp-contact-icon"><Phone size={16} aria-hidden /></span>
                              <span><small>{uiText('Thirr', 'Call', 'Anrufen')}</small>{phone}</span>
                            </a>
                          </li>
                        ) : null}
                        {email ? (
                          <li>
                            <a href={`mailto:${email}`}>
                              <span className="pp-contact-icon"><Mail size={16} aria-hidden /></span>
                              <span><small>{t('req.email')}</small>{email}</span>
                            </a>
                          </li>
                        ) : null}
                        {website ? (
                          <li>
                            <a href={externalHref(website)} target="_blank" rel="noopener noreferrer">
                              <span className="pp-contact-icon"><Globe size={16} aria-hidden /></span>
                              <span><small>{t('cards.website')}</small>{displayUrl(website)}</span>
                            </a>
                          </li>
                        ) : null}
                      </ul>
                      </div>
                    </div>
                  </Section>
                  </div>
                </div>
              </div>
            </article>
          ) : null}
      </main>
      <SiteFooter />
    </div>
  )
}
