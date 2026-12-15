import { Component, Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Hand, MapPinned, Move3d, X } from 'lucide-react'
import { fetchMarketplaceCityCounts, type MarketplaceCityCount } from '../../api/providerProfiles'
import { kosovoCityPoint } from '../../data/kosovoCityPoints'
import type { MapCity, MapPalette } from './ExpertsMapScene'
import './ExpertsMap.css'

const HeroKosovoMap = lazy(() => import('../HeroKosovoMap'))

type Filters = Parameters<typeof fetchMarketplaceCityCounts>[0]

type Props = {
  /** Whose numbers the map shows: the Experts tab's people or the Companies tab's firms. */
  kind?: 'experts' | 'companies'
  /** Listing filters except the city: the map always shows every city. */
  filters: Filters
  selectedCityId: string | null
  onSelectCity: (cityId: string | null) => void
}

const COLLAPSED_KEY = 'kk.expertsMap.collapsed'
const LIST_PREVIEW = 8

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

function readPalette(): MapPalette {
  const css = getComputedStyle(document.documentElement)
  const value = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback
  const dark = document.documentElement.dataset.theme === 'dark'
  return {
    accent: value('--accent', '#0a21c0'),
    surface: value('--surface', dark ? '#0b1020' : '#ffffff'),
    ink: value('--heading', dark ? '#f8fafc' : '#0f172a'),
    line: value('--border', '#e2e8f0'),
    dark,
  }
}

/** Follows light/dark mode so the scene's colours always match the page. */
function usePalette() {
  const [palette, setPalette] = useState<MapPalette>(() => readPalette())
  useEffect(() => {
    const observer = new MutationObserver(() => setPalette(readPalette()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] })
    return () => observer.disconnect()
  }, [])
  return palette
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query) return
    const onChange = () => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/** If WebGL fails mid-way (lost context, driver bug), keep the city list and drop the canvas. */
class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.warn('Experts map could not render:', error)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** Texts that name what is counted; everything else is shared by both maps. */
const KIND_KEYS = new Set(['title', 'summary', 'lead', 'listLabel', 'count', 'showing'])

export default function ExpertsMapSection({ kind = 'experts', filters, selectedCityId, onSelectCity }: Props) {
  const { t: translate, i18n } = useTranslation()
  const t = (key: string, options?: Record<string, unknown>) => {
    const [ns, name] = key.split('.')
    const next = ns === 'expertsMap' && kind === 'companies' && KIND_KEYS.has(name) ? `companiesMap.${name}` : key
    return translate(next, options)
  }
  const palette = usePalette()
  const reducedMotion = usePrefersReducedMotion()
  const [webgl] = useState(hasWebGL)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [counts, setCounts] = useState<{ total: number; cities: MarketplaceCityCount[] } | null>(null)
  const [error, setError] = useState(false)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const filtersKey = JSON.stringify(filters)
  const nameLang = i18n.language === 'sq' ? 'sq' : 'en'

  useEffect(() => {
    const controller = new AbortController()
    setError(false)
    fetchMarketplaceCityCounts(JSON.parse(filtersKey) as Filters, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setCounts(result) })
      .catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [filtersKey])

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, value ? '0' : '1')
      } catch {
        /* Private mode: the choice just isn't remembered. */
      }
      return !value
    })
  }

  // Cities the map can place, with their display names in the UI language.
  const cities: MapCity[] = useMemo(() => (counts?.cities ?? []).flatMap((city) => {
    const point = kosovoCityPoint(city.slug, city.name.sq)
    return point ? [{ id: city.id, name: city.name[nameLang] || city.name.sq, count: city.count, x: point.x, y: point.y, region: point.region }] : []
  }), [counts, nameLang])

  const ranked = useMemo(() => [...cities].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)), [cities])
  const withExperts = ranked.filter((city) => city.count > 0)
  const max = Math.max(1, ...ranked.map((city) => city.count))
  const selected = cities.find((city) => city.id === selectedCityId) ?? null
  const listed = showAll ? ranked : ranked.slice(0, LIST_PREVIEW)
  const countLabel = (count: number) => t('expertsMap.count', { count })

  const select = (id: string) => onSelectCity(id === selectedCityId ? null : id)

  const list = (
    <ol className="xmap-list" aria-label={t('expertsMap.listLabel')}>
      {listed.map((city) => {
        const isSelected = city.id === selectedCityId
        return (
          <li key={city.id}>
            <button
              type="button"
              className={`xmap-city${isSelected ? ' is-selected' : ''}${hoveredId === city.id ? ' is-hovered' : ''}`}
              aria-pressed={isSelected}
              onClick={() => select(city.id)}
              onMouseEnter={() => setHoveredId(city.id)}
              onMouseLeave={() => setHoveredId(null)}
              onFocus={() => setHoveredId(city.id)}
              onBlur={() => setHoveredId(null)}
            >
              <span className="xmap-city-name">{city.name}</span>
              <span className="xmap-city-count">{city.count}</span>
              <span className="xmap-city-bar" aria-hidden>
                <span style={{ width: `${city.count ? Math.max(4, (city.count / max) * 100) : 0}%` }} />
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )

  return (
    <section className={`xmap${collapsed ? ' is-collapsed' : ''}`} aria-labelledby="xmap-heading">
      <header className="xmap-head">
        <span className="xmap-head-icon" aria-hidden>
          <MapPinned size={18} />
        </span>
        <div className="xmap-head-copy">
          <h2 id="xmap-heading">{t('expertsMap.title')}</h2>
          <p>
            {counts
              ? t('expertsMap.summary', { count: counts.total, cities: withExperts.length })
              : error ? t('expertsMap.error') : t('expertsMap.loading')}
          </p>
        </div>
        <button type="button" className="xmap-toggle" onClick={toggleCollapsed} aria-expanded={!collapsed}>
          <span>{collapsed ? t('expertsMap.show') : t('expertsMap.hide')}</span>
          <ChevronDown size={16} aria-hidden />
        </button>
      </header>

      {!collapsed ? (
        <div className={`xmap-body${webgl ? '' : ' no-webgl'}`}>
          {webgl ? (
            <div className="xmap-stage">
              {counts ? (
                <SceneBoundary fallback={<div className="xmap-stage-fallback">{t('expertsMap.noWebgl')}</div>}>
                  <Suspense fallback={<div className="xmap-skeleton" aria-hidden />}>
                    <HeroKosovoMap
                      colors={{ accent: palette.accent, surface: palette.surface, ink: palette.ink }}
                      counts={Object.fromEntries((counts.cities ?? []).map((c) => [c.slug, c.count]))}
                      countLabel={countLabel}
                      onSelect={(city) => {
                        const targetName = city.name.toLowerCase()
                        const match = cities.find(
                          (c) =>
                            c.name.toLowerCase() === targetName ||
                            (city.slug === 'gllogoc' &&
                              (c.name.toLowerCase() === 'gllogoc' || c.name.toLowerCase() === 'drenas')),
                        )
                        if (match) {
                          select(match.id)
                        } else {
                          onSelectCity(city.slug)
                        }
                      }}
                      label={t('expertsMap.title')}
                      animate={!reducedMotion}
                    />
                  </Suspense>
                </SceneBoundary>
              ) : (
                <div className="xmap-skeleton" aria-hidden />
              )}
              <p className="xmap-hint" aria-hidden>
                <Move3d size={14} /> {t('expertsMap.hintDrag')}
                <span className="xmap-hint-sep" />
                <Hand size={14} /> {t('expertsMap.hintClick')}
              </p>
            </div>
          ) : null}

          <aside className="xmap-panel">
            {selected ? (
              <div className="xmap-selected" role="status">
                <span>
                  {t('expertsMap.showing')} <strong>{selected.name}</strong> · {countLabel(selected.count)}
                </span>
                <button type="button" onClick={() => onSelectCity(null)} aria-label={t('expertsMap.clear')}>
                  <X size={14} aria-hidden /> {t('expertsMap.allKosovo')}
                </button>
              </div>
            ) : (
              <p className="xmap-panel-lead">{t('expertsMap.lead')}</p>
            )}

            {counts ? list : (
              <div className="xmap-list-skeleton" aria-hidden>
                {Array.from({ length: 6 }, (_, index) => <span key={index} />)}
              </div>
            )}

            {counts && ranked.length > LIST_PREVIEW ? (
              <button type="button" className="xmap-more" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll}>
                {showAll ? t('expertsMap.showLess') : t('expertsMap.showAll', { count: ranked.length })}
              </button>
            ) : null}
          </aside>
        </div>
      ) : null}
    </section>
  )
}
