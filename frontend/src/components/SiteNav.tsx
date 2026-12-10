import MessageNavButton from '../chat/MessageNavButton'
import MessageUnreadBadge from '../chat/MessageUnreadBadge'
import { useTranslation } from 'react-i18next'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Dropdown, Label } from '@heroui/react'
import {
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  Gem,
  Globe,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  UserRound,
  Users,
<<<<<<< Updated upstream
  X,
=======
  Scale,
  Sparkles,
>>>>>>> Stashed changes
  type LucideIcon,
} from 'lucide-react'
import type { AuthUser } from '../api/auth'
import LanguageSwitcher from './LanguageSwitcher'
import ThemeToggle from './ThemeToggle'
import Logo from './Logo'
import { useAuth } from '../auth/AuthContext'
import { useCompareLawyers } from '../hooks/useCompareLawyers'
import { ROLE_LABELS } from '../dashboard/nav'
import i18n, { applyLanguage, LANGUAGES, type AppLanguage } from '../i18n'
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

const LANGUAGE_NAMES: Record<AppLanguage, string> = { sq: 'Shqip', en: 'English', de: 'Deutsch' }

/** Compact language picker for the desktop bar (the drawer keeps the full segmented switcher). */
function LanguageMenu() {
  const { t, i18n: i18nInstance } = useTranslation()
  const current = (i18nInstance.resolvedLanguage || i18nInstance.language || 'sq').slice(0, 2) as AppLanguage

  return (
    <Dropdown>
      <Dropdown.Trigger className="kk-nav-icon-btn kk-nav-lang-btn" aria-label={t('lang.label')}>
        <Globe size={17} aria-hidden />
        <span>{current.toUpperCase()}</span>
      </Dropdown.Trigger>
      <Dropdown.Popover placement="bottom end" className="kk-nav-popover kk-nav-lang-popover">
        <Dropdown.Menu
          aria-label={t('lang.label')}
          className="kk-nav-menu"
          onAction={(key) => applyLanguage(String(key) as AppLanguage)}
        >
          {LANGUAGES.map((language) => (
            <Dropdown.Item key={language} id={language} textValue={LANGUAGE_NAMES[language]}>
              <span className="kk-nav-lang-code">{language.toUpperCase()}</span>
              <Label>{LANGUAGE_NAMES[language]}</Label>
              {language === current ? <Check size={15} aria-hidden className="kk-nav-lang-check" /> : null}
            </Dropdown.Item>
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  )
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
  return <LanguageSwitcher variant="menu" />
}

export default function SiteNav() {
  const { t } = useTranslation()
  const { user, loading, logout } = useAuth()
  const { count: compareCount } = useCompareLawyers()
  const location = useLocation()
  const routeKey = routeKeyOf(location.pathname)
  const active = activeMarketplaceLink(location.pathname)
  const [scrolled, setScrolled] = useState(false)
  const [progress, setProgress] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
<<<<<<< Updated upstream
=======
  const scrolled = useScrolled()
  const { listRef, indicator, listProps } = useLinkIndicator(
    `${location.pathname}${location.search}|${compareCount}|${i18n.language}`,
  )
  const active = activeMarketplaceLink(location.pathname)
  const accountItems = user ? getAccountMenu(user) : []
  const closeMenu = () => setMenuOpen(false)
>>>>>>> Stashed changes

  // Compact header once the page has scrolled, plus a reading-progress line that fills as you go down.
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const max = document.documentElement.scrollHeight - window.innerHeight
      setScrolled(window.scrollY > 8)
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  // Close the mobile menu on navigation and with Escape.
  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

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
<<<<<<< Updated upstream
    <header className={`kh-header${scrolled ? ' is-scrolled' : ''}${menuOpen ? ' is-menu-open' : ''}`}>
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
            <Dropdown.Popover placement="bottom" className="kh-nav-popover">
              <Dropdown.Menu aria-label={t('nav.community')} className="kh-nav-menu kh-nav-menu--rich">
                <Dropdown.Item
                  id="community"
                  href={routePath('community')}
                  textValue={t('nav.community')}
                  className={routeKey === 'community' ? 'is-current' : undefined}
                >
                  <span className="kh-nav-menu-icon" aria-hidden>
                    <Users size={18} />
                  </span>
                  <span className="kh-nav-menu-text">
                    <Label>{t('nav.community')}</Label>
                    <span className="kh-nav-menu-desc">{t('kh.nav.communityDesc')}</span>
                  </span>
                </Dropdown.Item>
                <Dropdown.Item
                  id="guides"
                  href={routePath('guides')}
                  textValue={t('kh.nav.guides')}
                  className={routeKey === 'guides' || routeKey === 'guideDetail' ? 'is-current' : undefined}
                >
                  <span className="kh-nav-menu-icon" aria-hidden>
                    <BookOpen size={18} />
                  </span>
                  <span className="kh-nav-menu-text">
                    <Label>{t('kh.nav.guides')}</Label>
                    <span className="kh-nav-menu-desc">{t('kh.nav.guidesDesc')}</span>
                  </span>
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown.Popover>
          </Dropdown>
        </nav>

        <div className="kh-header-tools kk-nav-actions">
          <div className="kh-header-controls">
            <HeaderLanguages />
=======
    <div className="kk-nav-wrapper">
      <header className={scrolled ? 'kk-nav is-scrolled' : 'kk-nav'}>
        <span className="kk-nav-progress" aria-hidden="true" />
        <div className="tt-nav-inner kk-nav-inner">
        <Link to={routePath('home')} className="kk-nav-brand" aria-label={t('nav.home')}>
          <span className="kk-nav-brand-mark">
            <LogoMark size={34} />
          </span>
          <LogoWordmark height={22} className="kk-nav-brand-text" />
        </Link>

        <nav className="kk-nav-center" aria-label={t('nav.main')}>
          <ul ref={listRef} className="kk-nav-links" {...listProps}>
            <li
              className="kk-nav-indicator"
              aria-hidden="true"
              data-visible={indicator.visible || undefined}
              data-instant={indicator.instant || undefined}
              style={{ width: indicator.width, transform: `translateX(${indicator.x}px)` }}
            />
            <li>
              <Link
                to={routePath('services')}
                className="kk-nav-link"
                aria-current={active ? 'page' : undefined}
              >
                {t('nav.offers')}
              </Link>
            </li>
            <li>
              <Link
                to={routePath('compare')}
                className="kk-nav-link"
                aria-current={routeKeyOf(location.pathname) === 'compare' ? 'page' : undefined}
              >
                <span>{t('nav.compare')}</span>
                {compareCount > 0 ? <span className="kk-compare-nav-count">{compareCount}</span> : null}
              </Link>
            </li>
            <li>
              <Link
                to={routePath('community')}
                className="kk-nav-link"
                aria-current={routeKeyOf(location.pathname) === 'community' ? 'page' : undefined}
              >
                {t('nav.community')}
              </Link>
            </li>
            <li>
              <Link
                to={routePath('plans')}
                className="kk-nav-link"
                aria-current={routeKeyOf(location.pathname) === 'plans' ? 'page' : undefined}
              >
                {t('nav.plans')}
              </Link>
            </li>
            <li>
              <Link
                to={routePath('about')}
                className="kk-nav-link"
                aria-current={routeKeyOf(location.pathname) === 'about' ? 'page' : undefined}
              >
                {t('nav.about')}
              </Link>
            </li>
          </ul>
        </nav>

        <div className="kk-nav-actions">
          <Link
            to={routePath('aiAssistant')}
            className="kk-nav-ai-btn"
            aria-current={routeKeyOf(location.pathname) === 'aiAssistant' ? 'page' : undefined}
          >
            <Sparkles size={16} aria-hidden className="kk-nav-ai-icon" />
            <span className="kk-nav-ai-label">Këshilla AI</span>
          </Link>

          <div className="kk-nav-actions-desktop">
            <LanguageMenu />
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
            <>
              <Link to={routePath('login')} className="kh-login">
                {t('nav.login')}
              </Link>
              <Link to={routePath('register')} className="kh-btn kh-btn-dark kh-btn-sm">
                {t('nav.register')}
=======
            <div className="kk-nav-guest">
              <Link to={routePath('login')} className="kk-nav-login">
                {t('nav.login')}
              </Link>
              <Link to={routePath('register')} className="kk-nav-cta">
                <span>{t('nav.register')}</span>
                <ArrowRight size={15} aria-hidden className="kk-nav-cta-arrow" />
>>>>>>> Stashed changes
              </Link>
            </>
          )}
<<<<<<< Updated upstream
          <button
            type="button"
            className="kh-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="kh-mobile-menu"
            aria-label={menuOpen ? t('kh.nav.close') : t('kh.nav.menu')}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
          </button>
=======

          {!loading && !user ? (
            <Link to={routePath('register')} className="kk-nav-cta-mobile">
              {t('nav.register')}
            </Link>
          ) : null}

          <Drawer isOpen={menuOpen} onOpenChange={setMenuOpen}>
            <Button
              isIconOnly
              variant="ghost"
              size="sm"
              className="kk-nav-toggle"
              aria-label={menuOpen ? t('nav.close') : t('nav.open')}
              aria-expanded={menuOpen}
            >
              <Menu size={20} aria-hidden />
            </Button>
            <Drawer.Backdrop className="kk-nav-drawer-backdrop">
              <Drawer.Content placement="right" className="kk-nav-drawer">
                <Drawer.Dialog aria-label={t('nav.main')} className="kk-nav-drawer-dialog">
                  <Drawer.Header className="kk-nav-drawer-head">
                    <Link to={routePath('home')} className="kk-nav-brand" onClick={closeMenu}>
                      <span className="kk-nav-brand-mark">
                        <LogoMark size={34} />
                      </span>
                      <LogoWordmark height={22} className="kk-nav-brand-text" />
                    </Link>
                    <Drawer.CloseTrigger aria-label={t('nav.close')} />
                  </Drawer.Header>

                  <Drawer.Body className="kk-nav-drawer-body">
                    {user ? (
                      <div className="kk-nav-drawer-user">
                        <ProfileAvatar src={user.profilePhoto} seed={user.uid} size="md" className="kk-nav-avatar" />
                        <div className="kk-nav-account-meta">
                          <strong>{userDisplayName(user) || user.email}</strong>
                          {userDisplayName(user) ? <span>{user.email}</span> : null}
                        </div>
                      </div>
                    ) : null}

                    <nav aria-label={t('nav.mobile')}>
                      <ul className="kk-nav-drawer-list">
                        <li>
                          <Link
                            to={routePath('services')}
                            className="kk-nav-drawer-link has-icon"
                            aria-current={active ? 'page' : undefined}
                            onClick={closeMenu}
                          >
                            <Briefcase size={18} aria-hidden />
                            <span>{t('nav.offers')}</span>
                          </Link>
                        </li>
                        <li>
                          <Link
                            to={routePath('compare')}
                            className="kk-nav-drawer-link has-icon"
                            aria-current={routeKeyOf(location.pathname) === 'compare' ? 'page' : undefined}
                            onClick={closeMenu}
                          >
                            <Scale size={18} aria-hidden />
                            <span>{t('nav.compare')}</span>
                            {compareCount > 0 ? <span className="kk-compare-nav-count">{compareCount}</span> : null}
                          </Link>
                        </li>
                        <li>
                          <Link
                            to={routePath('community')}
                            className="kk-nav-drawer-link has-icon"
                            aria-current={routeKeyOf(location.pathname) === 'community' ? 'page' : undefined}
                            onClick={closeMenu}
                          >
                            <Users size={18} aria-hidden />
                            <span>{t('nav.community')}</span>
                          </Link>
                        </li>
                        <li>
                          <Link
                            to={routePath('plans')}
                            className="kk-nav-drawer-link has-icon"
                            aria-current={routeKeyOf(location.pathname) === 'plans' ? 'page' : undefined}
                            onClick={closeMenu}
                          >
                            <Gem size={18} aria-hidden />
                            <span>{t('nav.plans')}</span>
                          </Link>
                        </li>
                        <li>
                          <Link
                            to={routePath('about')}
                            className="kk-nav-drawer-link has-icon"
                            aria-current={routeKeyOf(location.pathname) === 'about' ? 'page' : undefined}
                            onClick={closeMenu}
                          >
                            <Info size={18} aria-hidden />
                            <span>{t('nav.about')}</span>
                          </Link>
                        </li>
                        <li>
                          <Link
                            to={routePath('aiAssistant')}
                            className="kk-nav-drawer-link kk-nav-drawer-link-ai"
                            aria-current={routeKeyOf(location.pathname) === 'aiAssistant' ? 'page' : undefined}
                            onClick={closeMenu}
                          >
                            <Sparkles size={18} aria-hidden />
                            <span>Këshilla AI</span>
                          </Link>
                        </li>
                      </ul>

                      {user ? (
                        <>
                          <Separator className="kk-nav-drawer-sep" />
                          <ul className="kk-nav-drawer-list">
                            {accountItems.map((item) => {
                              const Icon = ACCOUNT_ICONS[item.id]
                              return (
                                <li key={item.id}>
                                  <Link
                                    to={item.to}
                                    className="kk-nav-drawer-link has-icon"
                                    aria-current={location.pathname === item.to ? 'page' : undefined}
                                    onClick={closeMenu}
                                  >
                                    <Icon size={18} aria-hidden />
                                    <span>{t(item.label)}{item.id === 'messages' && <MessageUnreadBadge />}</span>
                                  </Link>
                                </li>
                              )
                            })}
                          </ul>
                        </>
                      ) : null}
                    </nav>

                    <Separator className="kk-nav-drawer-sep" />

                    <div className="kk-nav-drawer-prefs">
                      <div className="kk-nav-drawer-pref">
                        <span className="kk-nav-drawer-pref-label">{t('lang.label')}</span>
                        <LanguageSwitcher />
                      </div>
                      <div className="kk-nav-drawer-pref">
                        <span className="kk-nav-drawer-pref-label">{t('theme.label')}</span>
                        <ThemeToggle />
                      </div>
                    </div>
                  </Drawer.Body>

                  <Drawer.Footer className="kk-nav-drawer-foot">
                    {user ? (
                      <Button variant="danger-soft" fullWidth onPress={handleLogout}>
                        <LogOut size={16} aria-hidden />
                        {t('nav.logout')}
                      </Button>
                    ) : (
                      <>
                        <Link
                          to={routePath('login')}
                          className={buttonVariants({ variant: 'outline', fullWidth: true })}
                          onClick={closeMenu}
                        >
                          {t('nav.login')}
                        </Link>
                        <Link
                          to={routePath('register')}
                          className={buttonVariants({ variant: 'primary', fullWidth: true })}
                          onClick={closeMenu}
                        >
                          {t('nav.register')}
                        </Link>
                      </>
                    )}
                  </Drawer.Footer>
                </Drawer.Dialog>
              </Drawer.Content>
            </Drawer.Backdrop>
          </Drawer>
>>>>>>> Stashed changes
        </div>
      </div>

      <span className="kh-scroll-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />

      {menuOpen && (
        <div id="kh-mobile-menu" className="kh-mobile-menu">
          <nav className="kh-container" aria-label={t('kh.nav.main')}>
            <ul>
              {links.map((link) => (
                <li key={link.key}>
                  <Link to={link.to} aria-current={link.current ? 'page' : undefined}>
                    {link.label}
                    {link.badge ? <span className="kh-nav-badge">{link.badge}</span> : null}
                  </Link>
                </li>
              ))}
              <li>
                <Link to={routePath('guides')}>{t('kh.nav.guides')}</Link>
              </li>
              <li>
                <Link to={routePath('community')}>{t('nav.community')}</Link>
              </li>
            </ul>
            <div className="kh-mobile-menu-foot">
              <div className="kh-mobile-menu-row">
                <LanguageSwitcher variant="pill" className="kh-header-lang" />
                <ThemeToggle />
              </div>
              {!loading && !user && (
                <div className="kh-mobile-menu-auth">
                  <Link to={routePath('login')} className="kh-btn kh-btn-outline">
                    {t('nav.login')}
                  </Link>
                  <Link to={routePath('register')} className="kh-btn kh-btn-dark">
                    {t('nav.register')}
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  )
}
