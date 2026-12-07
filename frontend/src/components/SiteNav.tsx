import MessageNavButton from '../chat/MessageNavButton'
import MessageUnreadBadge from '../chat/MessageUnreadBadge'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { Dropdown, Label } from '@heroui/react'
import {
  Briefcase,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Settings,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { AuthUser } from '../api/auth'
import LanguageSwitcher from './LanguageSwitcher'
import ThemeToggle from './ThemeToggle'
import Logo from './Logo'
import { useAuth } from '../auth/AuthContext'
import { useCompareLawyers } from '../hooks/useCompareLawyers'
import { ROLE_LABELS } from '../dashboard/nav'
import i18n from '../i18n'
import { resolveActiveContext } from '../utils/dashboardPath'
import {
  activeMarketplaceLink,
  getAccountMenu,
  userDisplayName,
  type AccountMenuId,
} from '../utils/siteNavMenu'
import ProfileAvatar from './ProfileAvatar'
import NotificationBell from '../notifications/NotificationBell'
import { routeKeyOf, routePath } from '../routes/routeMap'
import './SiteNav.css'

const ACCOUNT_ICONS: Record<AccountMenuId, LucideIcon> = {
  profile: UserRound,
  dashboard: LayoutDashboard,
  offers: Briefcase,
  team: Users,
  messages: MessageCircle,
  settings: Settings,
}

function roleLabel(user: AuthUser) {
  const context = resolveActiveContext(user)
  return i18n.t(context === 'user' ? 'role.private' : ROLE_LABELS[context])
}

function AccountMenu({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const { t } = useTranslation()
  const items = getAccountMenu(user)
  const displayName = userDisplayName(user)
  const shortName = displayName.split(' ')[0]

  return (
    <Dropdown>
      <Dropdown.Trigger
        className="kk-nav-account"
        aria-label={displayName ? t('site.nav.account', { name: displayName }) : t('site.nav.myAccount')}
      >
        <ProfileAvatar
          src={user.profilePhoto}
          seed={user.uid}
          alt={displayName || t('site.nav.avatarAlt')}
          size="sm"
          className="kk-nav-avatar"
        />
        {shortName ? <span className="kk-nav-account-name">{shortName}</span> : null}
        <ChevronDown size={16} aria-hidden className="kk-nav-account-caret" />
      </Dropdown.Trigger>
      <Dropdown.Popover placement="bottom end" className="kk-nav-popover">
        <div className="kk-nav-account-head">
          <ProfileAvatar src={user.profilePhoto} seed={user.uid} size="md" className="kk-nav-avatar" />
          <div className="kk-nav-account-meta">
            <strong>{displayName || user.email}</strong>
            {displayName ? <span>{user.email}</span> : null}
            <span className="kk-nav-role">{roleLabel(user)}</span>
          </div>
        </div>
        <Dropdown.Menu aria-label={t('site.nav.accountMenu')} className="kk-nav-menu">
          {items.map((item) => {
            const Icon = ACCOUNT_ICONS[item.id]
            return (
              <Dropdown.Item key={item.id} id={item.id} href={item.to} textValue={t(item.label)}>
                <Icon size={16} aria-hidden className="kk-nav-menu-icon" />
                <Label>{t(item.label)}{item.id === 'messages' && <MessageUnreadBadge />}</Label>
              </Dropdown.Item>
            )
          })}
          <Dropdown.Item id="logout" textValue={t('nav.logout')} variant="danger" onAction={onLogout}>
            <LogOut size={16} aria-hidden className="kk-nav-menu-icon" />
            <Label>{t('nav.logout')}</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  )
}

/** Compact language control in the header actions. */
function HeaderLanguages() {
  return <LanguageSwitcher variant="dropdown" className="kh-header-lang" />
}

export default function SiteNav() {
  const { t } = useTranslation()
  const { user, loading, logout } = useAuth()
  const { count: compareCount } = useCompareLawyers()
  const location = useLocation()
  const routeKey = routeKeyOf(location.pathname)
  const active = activeMarketplaceLink(location.pathname)

  const links: Array<{ key: string; to: string; label: string; current: boolean; badge?: number }> = [
    { key: 'find', to: routePath('services'), label: t('kh.nav.findAdvice'), current: Boolean(active) || routeKey === 'professions' },
    { key: 'how', to: routePath('howItWorks'), label: t('kh.nav.how'), current: routeKey === 'howItWorks' },
    { key: 'providers', to: routePath('plans'), label: t('kh.nav.forProviders'), current: routeKey === 'plans' },
  ]
  const communityActive = routeKey === 'community' || routeKey === 'guides' || routeKey === 'guideDetail'
  if (compareCount > 0 || routeKey === 'compare') {
    links.push({
      key: 'compare',
      to: routePath('compare'),
      label: t('kh.nav.compare'),
      current: routeKey === 'compare',
      badge: compareCount,
    })
  }

  return (
    <header className="kh-header">
      <div className="kh-container kh-header-row">
        <Link to={routePath('home')} className="kh-logo" aria-label={t('nav.home')}>
          <Logo markSize={34} wordmarkHeight={21} />
        </Link>

        <nav className="kh-main-nav" aria-label={t('kh.nav.main')}>
          {links.map((link) => (
            <Link key={link.key} to={link.to} aria-current={link.current ? 'page' : undefined}>
              {link.label}
              {link.badge ? <span className="kh-nav-badge">{link.badge}</span> : null}
            </Link>
          ))}
          <Dropdown>
            <Dropdown.Trigger className="kh-nav-menu-trigger" aria-current={communityActive ? 'page' : undefined}>
              {t('nav.community')} <ChevronDown size={14} aria-hidden />
            </Dropdown.Trigger>
            <Dropdown.Popover placement="bottom">
              <Dropdown.Menu aria-label={t('nav.community')} className="kh-nav-menu">
                <Dropdown.Item id="community" href={routePath('community')} textValue={t('nav.community')}>
                  <Users size={16} aria-hidden />
                  <Label>{t('nav.community')}</Label>
                </Dropdown.Item>
                <Dropdown.Item id="guides" href={routePath('guides')} textValue={t('kh.nav.guides')}>
                  <MessageCircle size={16} aria-hidden />
                  <Label>{t('kh.nav.guides')}</Label>
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown.Popover>
          </Dropdown>
        </nav>

        <div className="kh-header-tools kk-nav-actions">
          <div className="kh-header-controls">
            <HeaderLanguages />
            <ThemeToggle />
          </div>
          {loading ? (
            <span className="kh-header-pending" aria-hidden />
          ) : user ? (
            <>
              <MessageNavButton />
              <NotificationBell />
              <AccountMenu user={user} onLogout={logout} />
            </>
          ) : (
            <>
              <Link to={routePath('login')} className="kh-login">
                {t('nav.login')}
              </Link>
              <Link to={routePath('register')} className="kh-btn kh-btn-dark kh-btn-sm">
                {t('nav.register')}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
