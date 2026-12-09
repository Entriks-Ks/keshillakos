import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router-dom'
import { fetchMarketplaceProviders, type MarketplaceProvider } from '../api/providerProfiles'
import ProfileAvatar from '../components/ProfileAvatar'
import SiteFooter from '../components/SiteFooter'
import SiteNav from '../components/SiteNav'
import { findGuideBySlug } from '../data/guides'
import { absoluteUrl, breadcrumbList, useJsonLd } from '../routes/jsonLd'
import { usePageMeta } from '../routes/pageMeta'
import { localeOfPath, routePath, type Locale } from '../routes/routeMap'
import { formatEuro } from '../utils/khFormat'
import { providerPath } from '../utils/publicPaths'
import '../styles/keshillohu-guide.css'
import './GuidesModern.css'

export default function GuideDetailPage() {
  const { t, i18n } = useTranslation()
  const { slug } = useParams<{ slug: string }>()
  const location = useLocation()
  const locale: Locale = localeOfPath(location.pathname) ?? (i18n.language === 'en' || i18n.language === 'de' ? i18n.language : 'sq')
  const guide = findGuideBySlug(slug)
  const [activeSection, setActiveSection] = useState<string>('')
  const [providers, setProviders] = useState<MarketplaceProvider[]>([])

  const sections = useMemo(() => (guide ? guide.sections[locale] : []), [guide, locale])
  const faqs = useMemo(() => (guide ? guide.faqs[locale] : []), [guide, locale])
  const sources = useMemo(() => (guide ? guide.sources[locale] : []), [guide, locale])
  const related = useMemo(
    () => (guide ? guide.relatedSlugs.map((s) => findGuideBySlug(s)).filter((g): g is NonNullable<typeof g> => Boolean(g)) : []),
    [guide],
  )

  usePageMeta(guide ? { title: guide.title[locale], description: guide.dek[locale] } : null)

  useEffect(() => {
    if (!sections.length) return
    setActiveSection(sections[0].id)
    const ids = [...sections.map((s) => s.id), 'faq']
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting)
        if (visible?.target.id) setActiveSection(visible.target.id)
      },
      { rootMargin: '-15% 0px -65% 0px' },
    )
    for (const id of ids) {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [sections])

  useEffect(() => {
    if (!guide) return
    const controller = new AbortController()
    fetchMarketplaceProviders({ limit: 3, sort: 'rating', tab: 'experts' }, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setProviders(items.slice(0, 3))
      })
      .catch(() => {
        if (!controller.signal.aborted) setProviders([])
      })
    return () => controller.abort()
  }, [guide])

  const guideUrl = guide ? absoluteUrl(routePath('guideDetail', { params: { slug: guide.slug } })) : ''

  useJsonLd('breadcrumbs', guide ? breadcrumbList([
    { name: t('kh.listing.home'), path: routePath('home') },
    { name: t('kh.guides.crumbs'), path: routePath('guides') },
    { name: guide.title[locale] },
  ]) : null)

  useJsonLd('guide-article', guide ? {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title[locale],
    description: guide.dek[locale],
    inLanguage: locale,
    datePublished: guide.lastChecked,
    dateModified: guide.lastChecked,
    author: { '@type': 'Organization', name: guide.authorName, url: absoluteUrl(routePath('about')) },
    publisher: { '@id': `${window.location.origin}/#org` },
    mainEntityOfPage: guideUrl,
  } : null)

  useJsonLd('guide-faq', guide && faqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  } : null)

  if (!guide) {
    return (
      <div className="kh-page kgm">
        <SiteNav />
        <main className="kh-container kh-section">
          <div className="kh-card" style={{ padding: 36, maxWidth: 640 }}>
            <h1 className="kh-h2">{t('kh.guides.notFoundTitle')}</h1>
            <p className="kh-lead-muted" style={{ marginBottom: 24 }}>{t('kh.guides.notFoundText')}</p>
            <Link className="kh-btn kh-btn-primary" to={routePath('guides')}>
              {t('kh.guides.backToGuides')}
            </Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    )
  }

  return (
    <div className="kh-page kgm">
      <SiteNav />
      <main>
        <header className="kh-g-head">
          <div className="kh-container">
            <nav className="kh-crumbs" aria-label={t('kh.listing.crumbs')}>
              <ol>
                <li><Link to={routePath('home')}>{t('kh.listing.home')}</Link></li>
                <li><Link to={routePath('guides')}>{t('kh.guides.crumbs')}</Link></li>
                <li aria-current="page">{guide.categoryLabel[locale]}</li>
              </ol>
            </nav>
            <h1>{guide.title[locale]}</h1>
            <p className="kh-g-dek">{guide.dek[locale]}</p>
            <div className="kh-byline">
              <span className="kh-byline-who">
                <span className="kh-byline-avatar" aria-hidden>{guide.authorInitials}</span>
                <span>
                  <strong>{guide.authorName}</strong>
                  {guide.authorRole[locale]}
                </span>
              </span>
              <span>{t('kh.guides.lastChecked', { date: guide.lastCheckedFormatted[locale] })}</span>
              <span>{t('kh.guides.readTime', { minutes: guide.readMinutes })}</span>
            </div>
          </div>
        </header>

        <div className="kh-container">
          <div className="kh-g-layout">
            <article className="kh-prose">
              <div className="kh-answer">
                <p className="kh-answer-k">{t('kh.guides.shortAnswer')}</p>
                <p>{guide.shortAnswer[locale]}</p>
              </div>

              {sections.map((section) => (
                <section key={section.id} id={section.id}>
                  <h2>{section.heading}</h2>
                  {section.paragraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                  {section.steps && section.steps.length > 0 ? (
                    <ol className="kh-steps-v">
                      {section.steps.map((step, idx) => (
                        <li key={idx}>
                          <h3>{step.title}</h3>
                          <p>{step.text}</p>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  {section.table ? (
                    <table className="kh-doc-table">
                      <thead>
                        <tr>
                          <th>{section.table.headers[0]}</th>
                          <th>{section.table.headers[1]}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {section.table.rows.map(([col1, col2], idx) => (
                          <tr key={idx}>
                            <td>{col1}</td>
                            <td>{col2}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : null}
                </section>
              ))}

              {faqs.length > 0 ? (
                <section id="faq" className="kh-details-list">
                  <h2>{t('kh.guides.faq')}</h2>
                  {faqs.map((faq, idx) => (
                    <details key={idx} open={idx === 0}>
                      <summary>{faq.q}</summary>
                      <p>{faq.a}</p>
                    </details>
                  ))}
                </section>
              ) : null}

              {sources.length > 0 ? (
                <section id="sources">
                  <h2 style={{ fontSize: 20 }}>{t('kh.guides.sources')}</h2>
                  <ol className="kh-sources">
                    {sources.map((src, idx) => (
                      <li key={idx}>{src}</li>
                    ))}
                  </ol>
                </section>
              ) : null}

              {related.length > 0 ? (
                <section>
                  <h2 style={{ fontSize: 20 }}>{t('kh.guides.related')}</h2>
                  <div className="kh-grid-2" style={{ marginTop: 16 }}>
                    {related.map((item) => (
                      <Link
                        key={item.slug}
                        to={routePath('guideDetail', { params: { slug: item.slug } })}
                        className="kh-guide-card kh-card-hover"
                        style={{ padding: 20 }}
                      >
                        <div>
                          <div className="kh-guide-card-cat">{item.categoryLabel[locale]}</div>
                          <h3 style={{ fontSize: 17, fontWeight: 600, marginBottom: 6 }}>{item.title[locale]}</h3>
                        </div>
                        <span className="kh-guide-card-go">{t('kh.guides.readTime', { minutes: item.readMinutes })} →</span>
                      </Link>
                    ))}
                  </div>
                </section>
              ) : null}
            </article>

            <aside className="kh-g-side">
              <nav className="kh-card kh-toc" aria-label={t('kh.guides.toc')}>
                <p className="kh-toc-title">{t('kh.guides.toc')}</p>
                <ol>
                  {sections.map((section) => (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        aria-current={activeSection === section.id ? 'true' : undefined}
                      >
                        {section.tocLabel}
                      </a>
                    </li>
                  ))}
                  {faqs.length > 0 ? (
                    <li>
                      <a href="#faq" aria-current={activeSection === 'faq' ? 'true' : undefined}>
                        {t('kh.guides.faq')}
                      </a>
                    </li>
                  ) : null}
                </ol>
              </nav>

              <div className="kh-card kh-help">
                <p className="kh-help-title">{t('kh.guides.helpTitle')}</p>
                <p className="kh-help-sub">{t('kh.guides.helpSub')}</p>
                {providers.map((provider) => (
                  <div key={provider.uid} className="kh-help-row">
                    <ProfileAvatar src={provider.photoUrl} seed={provider.uid} alt="" size={40} className="kh-help-avatar" />
                    <div>
                      <Link to={providerPath(provider)}>{provider.name}</Link>
                      <span>
                        {[
                          provider.ratingCount > 0 ? provider.ratingAverage.toFixed(1) : null,
                          provider.location || 'Online',
                          provider.priceFrom != null ? formatEuro(provider.priceFrom) : null,
                        ].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  </div>
                ))}
                <Link
                  className="kh-btn kh-btn-primary kh-btn-block"
                  to={routePath('services', { search: `categoryId=${encodeURIComponent(guide.categorySlug)}` })}
                >
                  {t('kh.guides.helpAll')}
                </Link>
              </div>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
