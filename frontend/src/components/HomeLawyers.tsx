import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowRight, BadgeCheck, MapPin } from 'lucide-react'
import { fetchMarketplaceProviders, type DirectoryExpert, type MarketplaceProvider } from '../api/providerProfiles'
import { routePath } from '../routes/routeMap'
import { providerPath } from '../utils/publicPaths'
import ProfileAvatar from './ProfileAvatar'

type LawyerCard = {
  id: string
  name: string
  subtitle: string
  place?: string
  license?: string | null
  photo?: string
  href: string
  verified: boolean
}

const SHOWN = 8
/** The register is sorted by name, so a random page gives a different, fair mix on each visit. */
const RANDOM_PAGES = 120

/** Albanian groups thousands with a space; browsers without Albanian locale data would print 1,507. */
function formatCount(value: number, language: string) {
  if (language === 'sq') return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
  return value.toLocaleString(language)
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last).toUpperCase()
}

function pickDiverse(cards: LawyerCard[], count: number) {
  // Prefer one lawyer per municipality, then fill up with the rest.
  const seen = new Set<string>()
  const first: LawyerCard[] = []
  const rest: LawyerCard[] = []
  for (const card of cards) {
    const key = card.place ?? card.id
    if (seen.has(key)) rest.push(card)
    else { seen.add(key); first.push(card) }
  }
  return [...first, ...rest].slice(0, count)
}

/** Homepage band with real lawyers: registered profiles first, then lawyers from the OAK register. */
export default function HomeLawyers() {
  const { t, i18n } = useTranslation()
  const [cards, setCards] = useState<LawyerCard[] | null>(null)
  const [total, setTotal] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const page = 1 + Math.floor(Math.random() * RANDOM_PAGES)
    fetchMarketplaceProviders(
      { tab: 'experts', profession: 'lawyer', includeDirectory: true, limit: 16, page },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return
        const registered = new Map<string, MarketplaceProvider>(result.map((provider) => [provider.id, provider]))
        const order = result.expertOrder ?? result.map((provider) => ({ kind: 'registered' as const, id: provider.id }))
        const list = order.flatMap((entry): LawyerCard[] => {
          if (entry.kind === 'directory') {
            const expert = entry as DirectoryExpert
            return [{
              id: expert.id,
              name: expert.fullName,
              subtitle: `${t(`lawyerDirectory.professions.${expert.profession ?? 'lawyer'}`)} · ${t(expert.source === 'arbk' ? 'lawyerDirectory.listedArbk' : 'lawyerDirectory.listed')}`,
              place: expert.municipality,
              license: expert.licenseNumber,
              href: routePath('lawyer', { params: { slug: expert.id } }),
              verified: false,
            }]
          }
          const provider = registered.get(entry.id)
          if (!provider) return []
          return [{
            id: provider.id,
            name: provider.name,
            subtitle: provider.title || provider.categoryLabels[0] || t('lawyerDirectory.lawyer'),
            place: provider.location,
            photo: provider.photoUrl,
            href: providerPath(provider),
            verified: provider.verification?.qualification === 'verified',
          }]
        })
        setTotal(result.counts?.experts ?? result.pagination.total)
        setCards(pickDiverse(list, SHOWN))
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [t])

  if (failed || (cards && cards.length === 0)) return null

  return (
    <section className="kh-container khm-law" aria-labelledby="khm-law-title">
      <div className="khm-law-head">
        <div>
          <span className="khm-eyebrow">{t('kh.home.lawyersKicker')}</span>
          <h2 id="khm-law-title" className="khm-h2">{t('kh.home.lawyersTitle')}</h2>
          <p className="khm-law-lead">
            {total > 0
              ? t('kh.home.lawyersLead', { count: total, total: formatCount(total, i18n.language) })
              : t('kh.home.lawyersLeadNoCount')}
          </p>
        </div>
        <div className="khm-law-actions">
          <Link to={routePath('experts')} className="khm-pill khm-pill--dark">
            {t('kh.home.lawyersAll')}
            <ArrowRight size={16} strokeWidth={2.2} aria-hidden />
          </Link>
          <Link to={routePath('compare')} className="khm-pill khm-pill--outline">{t('kh.home.lawyersCompare')}</Link>
        </div>
      </div>

      <ul className="khm-law-grid" aria-busy={cards === null}>
        {cards === null
          ? Array.from({ length: SHOWN }, (_, i) => <li key={i} className="khm-law-card is-loading" aria-hidden />)
          : cards.map((card) => (
            <li key={card.id} className="khm-law-card">
              <span className="khm-law-avatar">
                <ProfileAvatar src={card.photo} seed={card.id} size="fill" alt="" />
                {!card.photo && <span className="khm-law-initials" aria-hidden>{initials(card.name)}</span>}
              </span>
              <span className="khm-law-body">
                <Link to={card.href} className="khm-law-name">
                  {card.name}
                  {card.verified && <BadgeCheck size={16} strokeWidth={2.2} aria-label={t('kh.card.verified')} />}
                </Link>
                <span className="khm-law-sub">{card.subtitle}</span>
              </span>
              <span className="khm-law-meta">
                {card.place && <span><MapPin size={14} strokeWidth={2} aria-hidden />{card.place}</span>}
                {card.license && <span className="khm-law-license">{t('lawyerDirectory.license', { value: card.license })}</span>}
              </span>
              <span className="khm-law-foot" aria-hidden>
                {t('lawyerDirectory.profile')}
                <span className="khm-law-arrow">→</span>
              </span>
            </li>
          ))}
      </ul>
    </section>
  )
}
