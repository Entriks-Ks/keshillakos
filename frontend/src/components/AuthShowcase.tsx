import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { Banknote, Briefcase, Building2, Calculator, ChartNoAxesCombined, FileCheck2, Globe, HeartPulse, Scale, ShieldCheck, type LucideIcon } from 'lucide-react'
import { LogoMark } from './Logo'
import { localeOfPath, routePath, type Locale } from '../routes/routeMap'
import { PROFESSION_TAXONOMY } from '../data/taxonomy'

const GROUP_ICONS: Record<string, LucideIcon> = {
  law: Scale,
  notary: FileCheck2,
  tax: Calculator,
  finance: ChartNoAxesCombined,
  formation: Building2,
  management: Briefcase,
  health: HeartPulse,
}
import './AuthModern.css'

/**
 * Brand side of the login / register pages: flat blue panel with the logo,
 * the homepage promise and the three trust points (real claims from the brief).
 */
export default function AuthShowcase() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()
  const locale: Locale = localeOfPath(pathname) ?? (i18n.language === 'en' || i18n.language === 'de' ? i18n.language : 'sq')
  const groups = PROFESSION_TAXONOMY.filter((group) => GROUP_ICONS[group.id])
  const points = [
    { icon: ShieldCheck, title: t('kh.home.t1'), text: t('kh.home.t1Text') },
    { icon: Banknote, title: t('kh.home.t2'), text: t('kh.home.t2Text') },
    { icon: Globe, title: t('kh.home.t3'), text: t('kh.home.t3Text') },
  ]

  return (
    <aside className="login-visual auth-brand">
      <Link to={routePath('home')} className="auth-brand-logo" aria-label={t('nav.home')}>
        <span className="auth-brand-mark" aria-hidden="true">
          <LogoMark size={30} variant="white" />
        </span>
        <span className="auth-brand-word">keshillohu</span>
      </Link>

      <div className="auth-brand-body">
        <p className="auth-brand-title">{t('kh.home.title')}</p>
        <ul className="auth-brand-points">
          {points.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <span className="auth-brand-icon" aria-hidden="true">
                <Icon size={18} strokeWidth={1.8} />
              </span>
              <span>
                <strong>{title}</strong>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <ul className="auth-brand-chips" aria-hidden="true">
        {groups.map((group) => {
          const Icon = GROUP_ICONS[group.id]
          return (
            <li key={group.id}>
              <Icon size={14} strokeWidth={1.9} />
              {group.title[locale]}
            </li>
          )
        })}
      </ul>
    </aside>
  )
}
