import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import FooterFeedback from './FooterFeedback'
import LanguageSwitcher from './LanguageSwitcher'
import ThemeToggle from './ThemeToggle'
import Logo from './Logo'
import { routePath } from '../routes/routeMap'

/** Editorial multi-column footer, with quick paths for both visitors and providers. */
export default function SiteFooter() {
  const { t } = useTranslation()
  const columns = [
    {
      title: t('footer.clients'),
      links: [
        { label: t('footer.offers'), to: routePath('services') },
        { label: t('kh.footer.how'), to: routePath('howItWorks') },
        { label: t('kh.footer.guides'), to: routePath('guides') },
      ],
    },
    {
      title: t('footer.pros'),
      links: [
        { label: t('footer.become'), to: routePath('plans') },
        { label: t('kh.footer.pricing'), to: routePath('plans') },
        { label: t('footer.login'), to: routePath('login') },
      ],
    },
    {
      title: t('footer.company'),
      links: [
        { label: t('kh.footer.about'), to: routePath('about') },
        { label: t('kh.footer.community'), to: routePath('community') },
        { label: t('feedback.open'), to: '#feedback' },
      ],
    },
    {
      title: t('footer.legal'),
      links: [
        { label: t('kh.footer.terms'), to: routePath('terms') },
        { label: t('kh.footer.privacy'), to: routePath('privacy') },
        { label: t('kh.footer.cookies'), to: routePath('cookies') },
      ],
    },
  ]

  return (
    <footer className="kh-footer">
      <div className="kh-container kh-footer-main">
        <div className="kh-footer-brand">
          <Link to={routePath('home')} className="kh-logo" aria-label={t('nav.home')}>
            <Logo markSize={36} wordmarkHeight={22} variant="white" />
          </Link>
          <p>{t('footer.tagline')}</p>
          <Link to={routePath('services')} className="kh-footer-discover">
            {t('footer.explore')} <ArrowUpRight size={16} aria-hidden />
          </Link>
        </div>

        <nav className="kh-footer-columns" aria-label={t('kh.footer.label')}>
          {columns.map((column) => (
            <section key={column.title} className="kh-footer-column">
              <h2>{column.title}</h2>
              <ul>
                {column.links.map(({ label, to }) => (
                  <li key={`${label}-${to}`}>
                    {to === '#feedback' ? <FooterFeedback /> : <Link to={to}>{label}</Link>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      </div>

      <div className="kh-container kh-footer-bottom">
        <span className="kh-footer-copy">© {new Date().getFullYear()} Keshillohu. {t('footer.rights')}</span>
        <div className="kh-footer-tools">
          <LanguageSwitcher variant="text" />
          <ThemeToggle />
        </div>
      </div>
    </footer>
  )
}
