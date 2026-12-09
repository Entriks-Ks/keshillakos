import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import SiteFooter from '../components/SiteFooter'
import SiteNav from '../components/SiteNav'
import { GUIDES } from '../data/guides'
import { absoluteUrl, breadcrumbList, useJsonLd } from '../routes/jsonLd'
import { localeOfPath, routePath, type Locale } from '../routes/routeMap'
import { useLocation } from 'react-router-dom'
import '../styles/keshillohu-guide.css'
import './GuidesModern.css'

/** Card photos by topic, from public/images (no gavels, scales or handshakes, per the brief). */
const TOPIC_PHOTOS: Record<string, string> = {
  'accounting-and-business': '/images/subcategories/tax-consulting.avif',
  'legal-services': '/images/subcategories/notary-and-document-services.avif',
  'finance-and-insurance': '/images/subcategories/financial-consulting.avif',
}
const FALLBACK_PHOTO = '/images/subcategories/business-registration.avif'
/** A few guides get their own photo so neighbouring cards don't repeat. */
const GUIDE_PHOTOS: Record<string, string> = {
  'firma-im-kosovo-gruenden': '/images/subcategories/business-registration.avif',
}

export default function GuidesIndexPage() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const locale: Locale = localeOfPath(location.pathname) ?? (i18n.language === 'en' || i18n.language === 'de' ? i18n.language : 'sq')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')

  const categories = useMemo(() => {
    const map = new Map<string, string>()
    for (const guide of GUIDES) {
      map.set(guide.categorySlug, guide.categoryLabel[locale])
    }
    return Array.from(map.entries())
  }, [locale])

  const filtered = useMemo(
    () => (selectedCategory === 'all' ? GUIDES : GUIDES.filter((g) => g.categorySlug === selectedCategory)),
    [selectedCategory],
  )

  useJsonLd('breadcrumbs', breadcrumbList([
    { name: t('kh.listing.home'), path: routePath('home') },
    { name: t('kh.guides.crumbs') },
  ]))

  useJsonLd('guides-list', {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: t('kh.guides.title'),
    description: t('kh.guides.lead'),
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: GUIDES.map((g, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: absoluteUrl(routePath('guideDetail', { params: { slug: g.slug } })),
        name: g.title[locale],
      })),
    },
  })

  return (
    <div className="kh-page kgm">
      <SiteNav />
      <main>
        <header className="kh-subhead">
          <div className="kh-container">
            <nav className="kh-crumbs" aria-label={t('kh.listing.crumbs')}>
              <ol>
                <li><Link to={routePath('home')}>{t('kh.listing.home')}</Link></li>
                <li aria-current="page">{t('kh.guides.crumbs')}</li>
              </ol>
            </nav>
            <h1>{t('kh.guides.title')}</h1>
            <p className="kh-subhead-lead">{t('kh.guides.lead')}</p>
            <div className="kh-guides-filters" role="group" aria-label={t('kh.guides.crumbs')}>
              <button
                type="button"
                className={`kh-btn kh-btn-sm ${selectedCategory === 'all' ? 'kh-btn-dark' : 'kh-btn-outline'}`}
                onClick={() => setSelectedCategory('all')}
              >
                {t('kh.guides.allTopics')}
              </button>
              {categories.map(([slug, label]) => (
                <button
                  key={slug}
                  type="button"
                  className={`kh-btn kh-btn-sm ${selectedCategory === slug ? 'kh-btn-dark' : 'kh-btn-outline'}`}
                  onClick={() => setSelectedCategory(slug)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </header>

        <section className="kh-container kh-section">
          <div className="kh-guides-grid">
            {filtered.map((guide) => (
              <Link
                key={guide.slug}
                to={routePath('guideDetail', { params: { slug: guide.slug } })}
                className="kh-guide-card kh-card-hover"
              >
                <img
                  className="kh-guide-card-photo"
                  src={GUIDE_PHOTOS[guide.slug] ?? TOPIC_PHOTOS[guide.categorySlug] ?? FALLBACK_PHOTO}
                  alt=""
                  width={640}
                  height={360}
                  loading="lazy"
                  decoding="async"
                />
                <div className="kh-guide-card-body">
                  <div className="kh-guide-card-cat">{guide.categoryLabel[locale]}</div>
                  <h2>{guide.title[locale]}</h2>
                  <p>{guide.dek[locale]}</p>
                </div>
                <div className="kh-guide-card-meta">
                  <span>{t('kh.guides.readTime', { minutes: guide.readMinutes })} · {guide.lastCheckedFormatted[locale]}</span>
                  <span className="kh-guide-card-go">→</span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="kh-container" style={{ paddingBottom: 80 }}>
          <div className="kh-cta-pair">
            <div className="kh-cta kh-cta-light">
              <h2>{t('kh.home.cta1Title')}</h2>
              <p>{t('kh.home.cta1Text')}</p>
              <Link className="kh-btn kh-btn-outline" to={routePath('aiAssistant')}>
                {t('kh.home.cta1Btn')}
              </Link>
            </div>
            <div className="kh-cta kh-cta-dark">
              <h2>{t('kh.listing2.notSureTitle')}</h2>
              <p>{t('kh.listing2.notSureText')}</p>
              <Link className="kh-btn kh-btn-light" to={routePath('services')}>
                {t('kh.nav.findAdvice')}
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
