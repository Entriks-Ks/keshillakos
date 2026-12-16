import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Calendar,
  Check,
  Coins,
  ExternalLink,
  FileBadge,
  Globe,
  Link2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Video,
  X,
  type LucideIcon,
} from 'lucide-react'
import { toast } from '@heroui/react'
import { fetchProvidersComparison, type ProviderComparisonItem } from '../api/providers'
import {
  fetchDirectoryLawyer,
  fetchMarketplaceProviders,
  type DirectoryExpert,
  type DirectoryLawyerProfile,
} from '../api/providerProfiles'
import LawyerAvatar from '../components/LawyerAvatar'
import SendRequestButton from '../components/SendRequestButton'
import SiteFooter from '../components/SiteFooter'
import SiteNav from '../components/SiteNav'
import StartChatButton from '../components/StartChatButton'
import {
  MAX_COMPARE_LAWYERS,
  directoryCompareUid,
  directoryIdFromCompareUid,
  useCompareLawyers,
} from '../hooks/useCompareLawyers'
import { humanLabels } from '../utils/displayLabels'
import {
  formatDateLocale,
  intakeFor,
  isVerifiedLawyer,
  lawyerHasOnline,
  minServicePrice,
  profileUrlFor,
  publishedLanguages,
  sortedOpenSlots,
} from './compare/compareShared'
import { routePath } from '../routes/routeMap'
import './CompareLawyersPage.css'

type Translate = (key: string, params?: Record<string, string | number>) => string

/** One compared lawyer: a registered Keshillohu profile or a lawyer from the public OAK register. */
type Entry = {
  uid: string
  kind: 'registered' | 'directory'
  name: string
  subtitle: string
  photo?: string
  href: string
  verified: boolean
  place?: string
  region?: string
  license?: string | null
  status?: string | null
  office?: string | null
  phones: string[]
  emails: string[]
  sourceUrl?: string
  rating?: { average: number; count: number }
  priceFrom: number | null
  firstSlot: string | null
  slotCount: number
  languages: string[]
  online: boolean
  years: number | null
  specialties: string[]
  registered?: ProviderComparisonItem
}

/** A lawyer offered in the picker or the suggestions. */
type Candidate = { uid: string; name: string; subtitle: string; place?: string; photo?: string }

function registeredEntry(item: ProviderComparisonItem, t: Translate): Entry {
  const profile = item.profile
  const slots = sortedOpenSlots(item)
  const specialties = humanLabels(
    [...(profile?.specializations ?? []), ...(profile?.categoryLabels ?? [])],
    profile?.categories ?? [],
  )
  return {
    uid: item.uid,
    kind: 'registered',
    name: item.provider.name,
    subtitle: profile?.title || item.provider.headline || specialties[0] || t('lawyerDirectory.lawyer'),
    photo: profile?.photoUrl || item.provider.profilePhoto,
    href: profileUrlFor(item),
    verified: isVerifiedLawyer(item),
    place: profile?.location || item.provider.location,
    phones: profile?.publicPhone ? [profile.publicPhone] : [],
    emails: profile?.publicEmail ? [profile.publicEmail] : [],
    rating: { average: item.provider.ratingAverage || 0, count: item.provider.ratingCount || 0 },
    priceFrom: minServicePrice(item),
    firstSlot: slots[0]?.startAt ?? null,
    slotCount: slots.length,
    languages: publishedLanguages(item),
    online: lawyerHasOnline(item),
    years: profile?.yearsOfExperience ?? null,
    specialties,
    registered: item,
  }
}

function directoryEntry(uid: string, lawyer: DirectoryLawyerProfile, t: Translate): Entry {
  return {
    uid,
    kind: 'directory',
    name: lawyer.fullName,
    subtitle: t(`lawyerDirectory.professions.${lawyer.profession ?? 'lawyer'}`),
    href: routePath('lawyer', { params: { slug: lawyer.id } }),
    verified: false,
    place: lawyer.municipality,
    region: lawyer.region,
    license: lawyer.licenseNumber,
    status: lawyer.registrationStatus,
    office: lawyer.officeAddress,
    phones: lawyer.professionalPhones ?? [],
    emails: lawyer.professionalEmails ?? [],
    sourceUrl: lawyer.sourceUrl,
    priceFrom: null,
    firstSlot: null,
    slotCount: 0,
    languages: [],
    online: false,
    years: null,
    specialties: [],
  }
}

function Avatar({ uid, name, photo, size = 56 }: { uid: string; name: string; photo?: string; size?: number }) {
  return <LawyerAvatar name={name} seed={uid.replace(/^oak:/, '')} photo={photo} size={size} className="kcmp-avatar" />
}

function candidatesFrom(
  result: Awaited<ReturnType<typeof fetchMarketplaceProviders>>,
  t: Translate,
): Candidate[] {
  const byId = new Map(result.map((provider) => [provider.id, provider]))
  const order = result.expertOrder ?? result.map((provider) => ({ kind: 'registered' as const, id: provider.id }))
  return order.flatMap((entry): Candidate[] => {
    if (entry.kind === 'directory') {
      const expert = entry as DirectoryExpert
      return [{
        uid: directoryCompareUid(expert.id),
        name: expert.fullName,
        subtitle: t(`lawyerDirectory.professions.${expert.profession ?? 'lawyer'}`),
        place: expert.municipality,
      }]
    }
    const provider = byId.get(entry.id)
    if (!provider) return []
    return [{
      uid: provider.uid,
      name: provider.name,
      subtitle: provider.title || provider.categoryLabels[0] || t('lawyerDirectory.lawyer'),
      place: provider.location,
      photo: provider.photoUrl,
    }]
  })
}

/** Index of the single best value (ties crown nobody), or -1. */
function bestIndex(values: Array<number | null>, lowerIsBetter = false) {
  const valid = values.filter((v): v is number => v != null && v > 0)
  if (valid.length < 2) return -1
  const best = lowerIsBetter ? Math.min(...valid) : Math.max(...valid)
  const hits = values.filter((v) => v === best).length
  return hits === 1 ? values.indexOf(best) : -1
}

type Row = { key: string; icon: LucideIcon; label: string; cells: ReactNode[]; best?: number }

export default function CompareLawyersPage() {
  const { t } = useTranslation()
  const tr: Translate = useCallback((key, params) => t(key, params), [t])
  const { selectedUids, metaMap, addLawyer, removeLawyer, clearComparison, setComparison } = useCompareLawyers()
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(selectedUids.length > 0)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Candidate[]>([])
  const [searching, setSearching] = useState(false)
  const [suggestions, setSuggestions] = useState<Candidate[] | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const full = selectedUids.length >= MAX_COMPARE_LAWYERS

  // A shared link (?uids=a,b,c) replaces the stored selection once, on arrival.
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('uids')
    const parsed = (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, MAX_COMPARE_LAWYERS)
    if (parsed.length) setComparison(parsed)
  }, [setComparison])

  // The address bar always mirrors the selection, so the page can be shared as it is.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (selectedUids.length) url.searchParams.set('uids', selectedUids.join(','))
    else url.searchParams.delete('uids')
    window.history.replaceState(null, '', url.pathname + url.search)
  }, [selectedUids])

  // Load every selected lawyer: registered profiles in one request, register entries one by one.
  useEffect(() => {
    let cancelled = false
    if (!selectedUids.length) {
      setEntries([])
      setLoading(false)
      return
    }
    setLoading(true)
    const registeredUids = selectedUids.filter((uid) => !directoryIdFromCompareUid(uid))
    Promise.all([
      registeredUids.length ? fetchProvidersComparison(registeredUids).catch(() => []) : Promise.resolve([]),
      Promise.all(selectedUids.map(async (uid) => {
        const id = directoryIdFromCompareUid(uid)
        if (!id) return null
        const lawyer = await fetchDirectoryLawyer(id).catch(() => null)
        return lawyer ? directoryEntry(uid, lawyer, tr) : null
      })),
    ]).then(([registered, directory]) => {
      if (cancelled) return
      const byUid = new Map<string, Entry>()
      for (const item of registered) byUid.set(item.uid, registeredEntry(item, tr))
      for (const entry of directory) if (entry) byUid.set(entry.uid, entry)
      setEntries(selectedUids.map((uid) => byUid.get(uid) ?? {
        uid,
        kind: directoryIdFromCompareUid(uid) ? 'directory' : 'registered',
        name: metaMap[uid]?.name || t('compareUi.lawyerFallback'),
        subtitle: metaMap[uid]?.title || '',
        photo: metaMap[uid]?.photoUrl,
        href: '#',
        verified: false,
        phones: [],
        emails: [],
        priceFrom: null,
        firstSlot: null,
        slotCount: 0,
        languages: [],
        online: false,
        years: null,
        specialties: [],
      }))
      setLoading(false)
    })
    return () => { cancelled = true }
    // metaMap only fills the fallback name; reloading on its changes would refetch for nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUids, tr])

  // Suggestions: a random slice of the lawyer list, so each visit offers different people.
  useEffect(() => {
    const controller = new AbortController()
    const page = 1 + Math.floor(Math.random() * 120)
    fetchMarketplaceProviders({ tab: 'experts', profession: 'lawyer', includeDirectory: true, limit: 12, page }, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setSuggestions(candidatesFrom(result, tr)) })
      .catch(() => { if (!controller.signal.aborted) setSuggestions([]) })
    return () => controller.abort()
  }, [tr])

  // Search the whole list (registered and register lawyers) as the person types.
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      setSearching(false)
      return
    }
    const controller = new AbortController()
    setSearching(true)
    const timer = window.setTimeout(() => {
      fetchMarketplaceProviders({ tab: 'experts', profession: 'lawyer', includeDirectory: true, limit: 8, q }, controller.signal)
        .then((result) => { if (!controller.signal.aborted) setResults(candidatesFrom(result, tr)) })
        .catch(() => { if (!controller.signal.aborted) setResults([]) })
        .finally(() => { if (!controller.signal.aborted) setSearching(false) })
    }, 250)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [query, tr])

  function add(candidate: Candidate) {
    if (addLawyer(candidate.uid, { name: candidate.name, photoUrl: candidate.photo, title: candidate.subtitle })) {
      setQuery('')
      setResults([])
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.success(t('compareV2.linkCopied'))
    } catch {
      toast.danger(t('compareV2.linkFailed'))
    }
  }

  function focusSearch() {
    searchRef.current?.focus()
    searchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const freeSuggestions = (suggestions ?? []).filter((c) => !selectedUids.includes(c.uid))
  const onlyDirectory = entries.length > 0 && entries.every((e) => e.kind === 'directory')
  const columns = entries.length

  // Rows appear only when at least one lawyer has data for them, so nothing is a wall of dashes.
  const rows = useMemo<Row[]>(() => {
    if (!entries.length) return []
    const none = <span className="kcmp-none">{t('compareV2.notPublished')}</span>
    const list: Array<Row | null> = [
      entries.some((e) => e.place || e.region) ? {
        key: 'place', icon: MapPin, label: t('compareV2.rows.place'),
        cells: entries.map((e) => (e.place ? <><strong>{e.place}</strong>{e.region && e.region !== e.place ? <span className="kcmp-sub">{e.region}</span> : null}</> : none)),
      } : null,
      entries.some((e) => e.license || e.status) ? {
        key: 'license', icon: FileBadge, label: t('compareV2.rows.license'),
        cells: entries.map((e) => (e.license || e.status ? <>{e.license ? <strong>{e.license}</strong> : null}{e.status ? <span className="kcmp-pill">{e.status}</span> : null}</> : none)),
      } : null,
      {
        key: 'source', icon: ShieldCheck, label: t('compareV2.rows.source'),
        cells: entries.map((e) => (e.kind === 'directory'
          ? <><strong>{t('compareV2.sourceOak')}</strong><span className="kcmp-sub">{t('compareV2.sourceOakHint')}</span></>
          : <><strong className="kcmp-ok">{e.verified ? t('compareV2.sourceVerified') : t('compareV2.sourceProfile')}</strong><span className="kcmp-sub">{t('compareV2.sourceProfileHint')}</span></>)),
      },
      {
        key: 'rating', icon: Star, label: t('compareV2.rows.rating'),
        best: bestIndex(entries.map((e) => (e.rating?.count ? e.rating.average : null))),
        cells: entries.map((e) => (e.rating?.count
          ? <><strong>{e.rating.average.toFixed(1)} ★</strong><span className="kcmp-sub">{t('compareV2.reviews', { count: e.rating.count })}</span></>
          : none)),
      },
      {
        key: 'price', icon: Coins, label: t('compareV2.rows.price'),
        best: bestIndex(entries.map((e) => e.priceFrom), true),
        cells: entries.map((e) => (e.priceFrom ? <strong>{t('compareUi.priceFrom', { price: e.priceFrom })}</strong> : none)),
      },
      {
        key: 'slot', icon: Calendar, label: t('compareV2.rows.slot'),
        best: bestIndex(entries.map((e) => (e.firstSlot ? new Date(e.firstSlot).getTime() : null)), true),
        cells: entries.map((e) => (e.firstSlot
          ? <><strong>{formatDateLocale(e.firstSlot)}</strong><span className="kcmp-sub">{t('compareV2.slotCount', { count: e.slotCount })}</span></>
          : none)),
      },
      entries.some((e) => e.years) ? {
        key: 'years', icon: Briefcase, label: t('compareV2.rows.years'),
        best: bestIndex(entries.map((e) => e.years)),
        cells: entries.map((e) => (e.years ? <strong>{t('compareV2.years', { count: e.years })}</strong> : none)),
      } : null,
      entries.some((e) => e.specialties.length) ? {
        key: 'fields', icon: Scale, label: t('compareV2.rows.fields'),
        cells: entries.map((e) => (e.specialties.length
          ? <span className="kcmp-tags">{e.specialties.slice(0, 4).map((s) => <span key={s} className="kcmp-pill">{s}</span>)}</span>
          : none)),
      } : null,
      {
        key: 'lang', icon: Globe, label: t('compareV2.rows.languages'),
        cells: entries.map((e) => (e.languages.length || e.online
          ? <>{e.languages.length ? <strong>{e.languages.join(', ')}</strong> : null}{e.online ? <span className="kcmp-pill kcmp-pill--ok"><Video size={12} aria-hidden />{t('compareV2.online')}</span> : null}</>
          : none)),
      },
      entries.some((e) => e.office) ? {
        key: 'office', icon: Briefcase, label: t('compareV2.rows.office'),
        cells: entries.map((e) => (e.office ? <span>{e.office}</span> : none)),
      } : null,
      entries.some((e) => e.phones.length || e.emails.length) ? {
        key: 'contact', icon: Phone, label: t('compareV2.rows.contact'),
        cells: entries.map((e) => (e.phones.length || e.emails.length ? (
          <span className="kcmp-contacts">
            {e.phones.map((p) => <a key={p} href={`tel:${p.replace(/\s+/g, '')}`}><Phone size={13} aria-hidden />{p}</a>)}
            {e.emails.map((m) => <a key={m} href={`mailto:${m}`}><Mail size={13} aria-hidden />{m}</a>)}
          </span>
        ) : none)),
      } : null,
    ]
    return list.filter((row): row is Row => row !== null)
  }, [entries, t])

  const gridStyle = { '--kcmp-cols': String(Math.max(columns, 1)) } as CSSProperties

  return (
    <div className="kh-page kcmp">
      <SiteNav />
      <main>
        {/* ============ HERO ============ */}
        <section className="kh-container kcmp-hero" aria-labelledby="kcmp-title">
          <div className="kcmp-hero-copy">
            <nav className="kcmp-crumbs" aria-label={t('kh.listing.crumbs')}>
              <Link to={routePath('home')}>{t('kh.listing.home')}</Link>
              <span aria-hidden>/</span>
              <span>{t('compareV2.crumb')}</span>
            </nav>
            <span className="kcmp-eyebrow"><Scale size={14} aria-hidden />{t('compareV2.kicker')}</span>
            <h1 id="kcmp-title">{t('compareV2.title')}<span>{t('compareV2.titleAccent')}</span></h1>
            <p>{t('compareV2.lead')}</p>
          </div>

          <div className="kcmp-slots" aria-label={t('compareUi.dock.counter', { n: selectedUids.length, max: MAX_COMPARE_LAWYERS })}>
            {Array.from({ length: MAX_COMPARE_LAWYERS }, (_, i) => {
              const uid = selectedUids[i]
              const entry = uid ? entries.find((e) => e.uid === uid) : undefined
              const slotName = entry?.name ?? (uid ? metaMap[uid]?.name : undefined) ?? t('compareUi.lawyerFallback')
              const slotPhoto = entry?.photo ?? (uid ? metaMap[uid]?.photoUrl : undefined)
              return (
                <div key={uid ?? `free-${i}`} className={`kcmp-slot${uid ? ' is-filled' : ''}`}>
                  {uid ? (
                    <>
                      <Avatar uid={uid} name={slotName} photo={slotPhoto} size={64} />
                      <span className="kcmp-slot-name">{slotName}</span>
                    </>
                  ) : (
                    <button type="button" className="kcmp-slot-add" onClick={focusSearch} aria-label={t('compareV2.addLawyer')}>
                      <Plus size={22} aria-hidden />
                    </button>
                  )}
                  {i < MAX_COMPARE_LAWYERS - 1 && <span className="kcmp-vs" aria-hidden>vs</span>}
                </div>
              )
            })}
            <span className="kcmp-slots-count">{selectedUids.length}/{MAX_COMPARE_LAWYERS}</span>
          </div>
        </section>

        {/* ============ PICKER ============ */}
        <section className="kh-container kcmp-picker-wrap" aria-label={t('compareV2.addLawyer')}>
          <div className="kcmp-picker">
            <label className="kcmp-search" htmlFor="kcmp-q">
              <Search size={20} aria-hidden />
              <span className="sr-only">{t('compareV2.searchLabel')}</span>
              <input
                id="kcmp-q"
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={full ? t('compareV2.searchFull') : t('compareV2.searchPlaceholder')}
                disabled={full}
                autoComplete="off"
              />
              {query && (
                <button type="button" className="kcmp-icon-btn" onClick={() => setQuery('')} aria-label={t('compareV2.clearSearch')}>
                  <X size={16} aria-hidden />
                </button>
              )}
            </label>
            {selectedUids.length > 0 && (
              <div className="kcmp-picker-actions">
                <button type="button" className="kcmp-btn kcmp-btn--ghost" onClick={() => void copyLink()}>
                  <Link2 size={16} aria-hidden />{t('compareV2.copyLink')}
                </button>
                <button
                  type="button"
                  className="kcmp-btn kcmp-btn--ghost"
                  onClick={() => { clearComparison(); toast.info(t('compare.cleared', 'Krahasimi u pastrua')) }}
                >
                  <Trash2 size={16} aria-hidden />{t('compare.clear', 'Pastro')}
                </button>
              </div>
            )}
          </div>

          {query.trim().length >= 2 && (
            <ul className="kcmp-results" aria-busy={searching} aria-label={t('compareV2.resultsLabel')}>
              {searching && results.length === 0 ? (
                <li className="kcmp-results-note">{t('compareV2.searching')}</li>
              ) : results.length === 0 ? (
                <li className="kcmp-results-note">{t('compareV2.noResults')}</li>
              ) : results.map((c) => {
                const chosen = selectedUids.includes(c.uid)
                return (
                  <li key={c.uid}>
                    <Avatar uid={c.uid} name={c.name} photo={c.photo} size={40} />
                    <span className="kcmp-result-text">
                      <strong>{c.name}</strong>
                      <span>{[c.subtitle, c.place].filter(Boolean).join(' · ')}</span>
                    </span>
                    <button
                      type="button"
                      className={`kcmp-btn ${chosen ? 'kcmp-btn--done' : 'kcmp-btn--dark'}`}
                      onClick={() => (chosen ? removeLawyer(c.uid) : add(c))}
                      disabled={!chosen && full}
                      aria-pressed={chosen}
                    >
                      {chosen ? <><Check size={15} aria-hidden />{t('compareV2.added')}</> : <><Plus size={15} aria-hidden />{t('compareV2.add')}</>}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* ============ EMPTY STATE ============ */}
        {selectedUids.length === 0 && (
          <section className="kh-container kcmp-empty" aria-labelledby="kcmp-how">
            <h2 id="kcmp-how" className="sr-only">{t('compareV2.howTitle')}</h2>
            <ol className="kcmp-steps">
              {[1, 2, 3].map((n) => (
                <li key={n}>
                  <span className="kcmp-step-n">0{n}</span>
                  <strong>{t(`compareV2.step${n}`)}</strong>
                  <span>{t(`compareV2.step${n}Text`)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* ============ COMPARISON ============ */}
        {selectedUids.length > 0 && (
          <section className="kh-container kcmp-board-wrap" aria-labelledby="kcmp-board-title" aria-busy={loading}>
            <h2 id="kcmp-board-title" className="sr-only">{t('compareV2.boardTitle')}</h2>
            {onlyDirectory && !loading && (
              <p className="kcmp-note">
                <Sparkles size={16} aria-hidden />
                {t('compareV2.directoryNote')}
              </p>
            )}
            <div className="kcmp-scroll">
              <div className="kcmp-board" style={gridStyle}>
                {/* Header: one card per lawyer */}
                <div className="kcmp-corner" aria-hidden />
                {loading && entries.length === 0
                  ? selectedUids.map((uid) => <div key={uid} className="kcmp-head is-loading" aria-hidden />)
                  : entries.map((e) => (
                    <article key={e.uid} className="kcmp-head">
                      <button
                        type="button"
                        className="kcmp-remove"
                        onClick={() => removeLawyer(e.uid)}
                        aria-label={t('compareUi.removeNamed', { name: e.name })}
                      >
                        <X size={15} aria-hidden />
                      </button>
                      <Avatar uid={e.uid} name={e.name} photo={e.photo} size={72} />
                      <h3>
                        <Link to={e.href}>{e.name}</Link>
                        {e.verified && <BadgeCheck size={17} aria-label={t('compare.verified')} />}
                      </h3>
                      <p>{e.subtitle}</p>
                      <span className={`kcmp-kind is-${e.kind}`}>
                        {e.kind === 'directory' ? t('compareV2.kindDirectory') : t('compareV2.kindRegistered')}
                      </span>
                    </article>
                  ))}

                {/* Rows */}
                {rows.map((row) => (
                  <div key={row.key} className="kcmp-row" role="group" aria-label={row.label}>
                    <div className="kcmp-label">
                      <row.icon size={17} aria-hidden />
                      <span>{row.label}</span>
                    </div>
                    {row.cells.map((cell, i) => (
                      <div key={entries[i].uid} className={`kcmp-cell${row.best === i ? ' is-best' : ''}`}>
                        <span className="kcmp-cell-label" aria-hidden>{row.label}</span>
                        {cell}
                        {row.best === i && <span className="kcmp-best"><Trophy size={12} aria-hidden />{t('compareV2.best')}</span>}
                      </div>
                    ))}
                  </div>
                ))}

                {/* Actions */}
                {entries.length > 0 && (
                  <div className="kcmp-row kcmp-row--actions">
                    <div className="kcmp-label" aria-hidden />
                    {entries.map((e) => (
                      <div key={e.uid} className="kcmp-cell kcmp-actions">
                        {e.kind === 'registered' && e.registered ? (
                          <>
                            <SendRequestButton
                              providerUid={e.uid}
                              providerName={e.name}
                              intake={intakeFor(e.registered, tr)}
                              compact
                              ctaLabel={t('compareV2.request')}
                            />
                            <StartChatButton
                              providerUid={e.uid}
                              providerName={e.name}
                              hideGuestHint
                              label={t('compareV2.message')}
                              className="kcmp-btn kcmp-btn--outline"
                            />
                          </>
                        ) : null}
                        <Link to={e.href} className="kcmp-btn kcmp-btn--dark">
                          {t('compareV2.profile')}<ArrowRight size={15} aria-hidden />
                        </Link>
                        {e.sourceUrl && (
                          <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="kcmp-btn kcmp-btn--outline">
                            {t('compareV2.oakSource')}<ExternalLink size={14} aria-hidden />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ============ SUGGESTIONS ============ */}
        {!full && (
          <section className="kh-container kcmp-suggest" aria-labelledby="kcmp-suggest-title">
            <div className="kcmp-suggest-head">
              <h2 id="kcmp-suggest-title">
                {selectedUids.length ? t('compareV2.suggestMore') : t('compareV2.suggestTitle')}
              </h2>
              <Link to={routePath('experts')} className="kcmp-link">{t('compareV2.allLawyers')} →</Link>
            </div>
            <ul className="kcmp-suggest-grid">
              {suggestions === null
                ? Array.from({ length: 6 }, (_, i) => <li key={i} className="kcmp-sugg is-loading" aria-hidden />)
                : freeSuggestions.slice(0, 6).map((c) => (
                  <li key={c.uid} className="kcmp-sugg">
                    <Avatar uid={c.uid} name={c.name} photo={c.photo} size={48} />
                    <span className="kcmp-result-text">
                      <strong>{c.name}</strong>
                      <span>{[c.subtitle, c.place].filter(Boolean).join(' · ')}</span>
                    </span>
                    <button
                      type="button"
                      className="kcmp-add-round"
                      onClick={() => add(c)}
                      aria-label={t('compareV2.addNamed', { name: c.name })}
                    >
                      <Plus size={18} aria-hidden />
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
