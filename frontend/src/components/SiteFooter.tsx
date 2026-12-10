import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import FooterFeedback from './FooterFeedback'
<<<<<<< Updated upstream
import LanguageSwitcher from './LanguageSwitcher'
import ThemeToggle from './ThemeToggle'
import Logo from './Logo'
import { routePath } from '../routes/routeMap'
=======
import SocialIcon from './SocialIcon'
import { routePath } from '../routes/routeMap'

const SOCIAL: Array<{ key: SocialLinkKey; label: string }> = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'linkedin', label: 'LinkedIn' },
]
>>>>>>> Stashed changes

/**
 * Site footer: brand with a short tagline, four link columns, and a bottom
 * bar with language and theme.
 */
export default function SiteFooter() {
  const { t } = useTranslation()
  const columns = [
    {
      title: t('footer.clients'),
      links: [
<<<<<<< Updated upstream
        { label: t('footer.offers'), to: routePath('services') },
        { label: t('kh.footer.how'), to: routePath('howItWorks') },
        { label: t('kh.footer.guides'), to: routePath('guides') },
=======
        { label: t('footer.explore'), to: routePath('home', { hash: 'categories' }) },
        { label: t('footer.offers'), to: routePath('services') },
        { label: t('footer.how'), to: routePath('home', { hash: 'how' }) },
>>>>>>> Stashed changes
      ],
    },
    {
      title: t('footer.pros'),
      links: [
<<<<<<< Updated upstream
        { label: t('footer.become'), to: routePath('plans') },
        { label: t('kh.footer.pricing'), to: routePath('plans') },
        { label: t('footer.login'), to: routePath('login') },
=======
        { label: t('nav.plans'), to: routePath('plans') },
        { label: t('footer.become'), to: routePath('register') },
        { label: t('footer.login'), to: routePath('login') },
      ],
    },
    {
      title: t('footer.support'),
      links: [
        { label: t('footer.how'), to: routePath('home', { hash: 'how' }) },
        { label: t('footer.create'), to: routePath('register') },
>>>>>>> Stashed changes
      ],
    },
    {
      title: t('footer.company'),
      links: [
<<<<<<< Updated upstream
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
=======
        { label: t('footer.about'), to: routePath('about') },
        { label: t('footer.why'), to: routePath('home', { hash: 'trust' }) },
>>>>>>> Stashed changes
      ],
    },
  ]

  return (
<<<<<<< Updated upstream
    <footer className="kh-footer khf">
      <div className="kh-container khf-top">
        <h2>{t('kh.home.title')}</h2>
        <div className="khf-top-actions">
          <Link to={routePath('services')} className="khf-start">
            {t('kh.nav.findAdvice')}
            <span aria-hidden>→</span>
          </Link>
          <Link to={routePath('aiAssistant')} className="khf-start khf-start--ghost">
            {t('kh.home.cta1Btn')}
          </Link>
        </div>
      </div>
=======
    <footer className="tt-footer">
      <div className="tt-section-inner tt-footer-inner">
        <div className="tt-footer-main">
          <div className="tt-footer-about">
            <RouterLink to={routePath('home')} className="brand brand-link tt-footer-brand" aria-label={t('nav.home')}>
              <LogoMark size={32} />
              <LogoWordmark height={21} variant="white" />
            </RouterLink>
            <p>{t('footer.tagline')}</p>
            <div className="tt-footer-social" aria-label={t('footer.social')}>
              {SOCIAL.map(({ key, label }) => (
                <span key={key} title={label}>
                  <SocialIcon name={key} size={18} />
                  <span className="sr-only">{label}</span>
                </span>
              ))}
            </div>
            <FooterFeedback />
          </div>
>>>>>>> Stashed changes

      <div className="kh-container kh-footer-main">
        <div className="kh-footer-brand">
          <Link to={routePath('home')} className="kh-logo" aria-label={t('nav.home')}>
            <Logo markSize={36} wordmarkHeight={22} variant="white" />
          </Link>
          <p>{t('footer.tagline')}</p>
        </div>

<<<<<<< Updated upstream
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
        <span className="kh-footer-copy">
          © {new Date().getFullYear()} Keshillohu. {t('footer.rights')}
        </span>
        <div className="kh-footer-tools">
          <LanguageSwitcher variant="pill" className="khf-lang" />
          <ThemeToggle />
=======
        <Separator className="tt-footer-divider" />
        <div className="tt-footer-bottom">
          <small>© {new Date().getFullYear()} Këshillohu. {t('footer.rights')}</small>
          <div className="tt-footer-legal" aria-label={t('footer.legal')}>
            <RouterLink to={routePath('terms')} className="tt-footer-link">{t('footer.terms')}</RouterLink>
            <RouterLink to={routePath('privacy')} className="tt-footer-link">{t('footer.privacy')}</RouterLink>
            <RouterLink to={routePath('cookies')} className="tt-footer-link">{t('footer.cookies')}</RouterLink>
          </div>
>>>>>>> Stashed changes
        </div>
      </div>
    </footer>
  )
}
