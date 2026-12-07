import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { fetchCategories, type CatalogCategory } from '../api/catalog'
import SiteFooter from '../components/SiteFooter'
import SiteNav from '../components/SiteNav'
import { PROFESSION_TAXONOMY } from '../data/taxonomy'
import { breadcrumbList, useJsonLd } from '../routes/jsonLd'
import { localeOfPath, routePath, type Locale } from '../routes/routeMap'

export default function ProfessionsPage() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const locale: Locale = localeOfPath(location.pathname) ?? (i18n.language === 'en' || i18n.language === 'de' ? i18n.language : 'sq')
  const [categories, setCategories] = useState<CatalogCategory[]>([])
  const [filter, setFilter] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetchCategories(controller.signal)
      .then((items) => setCategories(items.filter((c) => c.isActive)))
      .catch(() => setCategories([]))
    return () => controller.abort()
  }, [])

  const categoryIdBySlug = useMemo(
    () => new Map(categories.map((c) => [c.slug, c._id])),
    [categories],
  )

  function categoryHref(slug: string) {
    const id = categoryIdBySlug.get(slug)
    return routePath('services', id ? { search: `categoryId=${encodeURIComponent(id)}` } : undefined)
  }

  const allProfessionsAZ = useMemo(() => {
    const needle = filter.trim().toLowerCase()
    const items = PROFESSION_TAXONOMY.flatMap((group) =>
      group.professions.map((prof) => ({
        name: prof.name[locale],
        groupTitle: group.title[locale],
        categorySlug: group.categorySlug,
        query: prof.query,
        requiresLicense: prof.requiresLicense,
      })),
    )
    return items
      .filter((item) => !needle || item.name.toLowerCase().includes(needle) || item.groupTitle.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name, locale))
  }, [locale, filter])

  useJsonLd('breadcrumbs', breadcrumbList([
    { name: t('kh.listing.home'), path: routePath('home') },
    { name: t('kh.professions.crumbs') },
  ]))

  return (
    <div className="kh-page">
      <SiteNav />
      <main>
        <header className="kh-subhead">
          <div className="kh-container">
            <nav className="kh-crumbs" aria-label={t('kh.listing.crumbs')}>
              <ol>
                <li><Link to={routePath('home')}>{t('kh.listing.home')}</Link></li>
                <li aria-current="page">{t('kh.professions.crumbs')}</li>
              </ol>
            </nav>
            <h1>{t('kh.professions.title')}</h1>
            <p className="kh-subhead-lead">{t('kh.professions.lead')}</p>
          </div>
        </header>

        <section className="kh-container kh-section" aria-labelledby="groups-title">
          <h2 id="groups-title" className="kh-h2" style={{ marginBottom: 28 }}>
            {t('kh.professions.groupsTitle')}
          </h2>
          <div className="kh-grid-2">
            {PROFESSION_TAXONOMY.map((group) => (
              <div key={group.id} className="kh-card" style={{ padding: 28 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 8 }}>
                  <h3 style={{ fontSize: 21, fontWeight: 700 }}>{group.title[locale]}</h3>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--kh-muted)' }}>
                    <ShieldCheck size={14} aria-hidden />
                    {group.requiresLicense ? t('kh.professions.licensed') : t('kh.professions.qualified')}
                  </span>
                </div>
                <p style={{ color: 'var(--kh-ink-2)', fontSize: 15, marginBottom: 18 }}>
                  {group.examples[locale]}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                  {group.professions.map((prof) => (
                    <Link
                      key={prof.query}
                      to={routePath('services', { search: `q=${encodeURIComponent(prof.query)}` })}
                      className="kh-tag"
                    >
                      {prof.name[locale]}
                    </Link>
                  ))}
                </div>
                <Link to={categoryHref(group.categorySlug)} style={{ fontWeight: 600, fontSize: 15 }}>
                  {t('kh.professions.browseCategory')}
                </Link>
              </div>
            ))}
          </div>
        </section>

        <section className="kh-band">
          <div className="kh-container kh-section" aria-labelledby="az-title">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, marginBottom: 28 }}>
              <h2 id="az-title" className="kh-h2">{t('kh.professions.azTitle')}</h2>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, fontWeight: 600, color: 'var(--kh-muted)' }}>
                <span className="sr-only">{t('kh.professions.filterPlaceholder')}</span>
                <input
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder={t('kh.professions.filterPlaceholder')}
                  style={{
                    minHeight: 44,
                    minWidth: 260,
                    padding: '0 14px',
                    border: '1px solid var(--kh-line-2)',
                    borderRadius: 'var(--kh-radius-sm)',
                    background: 'var(--kh-surface)',
                    color: 'var(--kh-ink)',
                    font: '400 15px var(--font-body)',
                  }}
                />
              </label>
            </div>

            {allProfessionsAZ.length === 0 ? (
              <p className="kh-muted">{t('kh.professions.empty')}</p>
            ) : (
              <div className="kh-grid-3">
                {allProfessionsAZ.map((item) => (
                  <Link
                    key={`${item.categorySlug}-${item.query}`}
                    to={routePath('services', { search: `q=${encodeURIComponent(item.query)}` })}
                    className="kh-card kh-card-hover"
                    style={{ padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, textDecoration: 'none' }}
                  >
                    <span>
                      <strong style={{ display: 'block', color: 'var(--kh-ink)', fontSize: 16 }}>{item.name}</strong>
                      <span style={{ fontSize: 13, color: 'var(--kh-muted)' }}>{item.groupTitle}</span>
                    </span>
                    <span aria-hidden style={{ color: 'var(--kh-accent)', fontWeight: 600 }}>→</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
