import { NotificationProvider } from './notifications/NotificationProvider'
import { CallProvider } from './calls/CallContext'
import CallManagerUI from './calls/CallManagerUI'
import { lazy, Suspense, type ReactNode } from 'react'
import { RouterProvider, Toast } from '@heroui/react'
import { BrowserRouter, Navigate, Route, Routes, useHref, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { PendingVerificationRoute, ProtectedRoute, PublicOnlyRoute, RoleRoute } from './auth/ProtectedRoute'
import ScrollToTop from './components/ScrollToTop'
import { LegacyRedirect, LocaleSync } from './routes/LocaleRouting'
import { localizedRoutes } from './routes/localizedRoutes'
import { SeoProvider } from './routes/Seo'
import HomePage from './pages/HomePage'
import CompareDock from './components/CompareDock'
import i18n from './i18n'
import { setPriceTranslator } from './utils/serviceDiscovery'

// Price labels are built in a node-tested util; route them through i18next at call time.
setPriceTranslator((key, options) => i18n.t(key, options))

const DashboardShell = lazy(() => import('./dashboard/DashboardShell'))
const AdminUsersPanel = lazy(() => import('./dashboard/AdminUsersPanel'))
const AvailabilityPanel = lazy(() => import('./dashboard/AvailabilityPanel'))
const AdminOverviewPage = lazy(() => import('./dashboard/OverviewPages').then((module) => ({ default: module.AdminOverviewPage })))
const CompanyOverviewPage = lazy(() => import('./dashboard/CompanyOverviewPage').then((module) => ({ default: module.CompanyOverviewPage })))
const ProviderOverviewPage = lazy(() => import('./dashboard/ProviderOverviewPage').then((module) => ({ default: module.ProviderOverviewPage })))
const UserOverviewPage = lazy(() => import('./dashboard/UserOverviewPage').then((module) => ({ default: module.UserOverviewPage })))
const OwnRatingsPage = lazy(() => import('./dashboard/SharedPages').then((module) => ({ default: module.OwnRatingsPage })))
const ProfilePage = lazy(() => import('./dashboard/SharedPages').then((module) => ({ default: module.ProfilePage })))
const SettingsPage = lazy(() => import('./dashboard/SettingsPage').then((module) => ({ default: module.SettingsPage })))
const AdminRequestsPanel = lazy(() => import('./dashboard/RequestPanels').then((module) => ({ default: module.AdminRequestsPanel })))
const ProviderInboxPanel = lazy(() => import('./dashboard/ProviderInboxPage').then((module) => ({ default: module.ProviderInboxPage })))
const UserRequestsPanel = lazy(() => import('./dashboard/UserRequestsPage').then((module) => ({ default: module.UserRequestsPage })))
const MessagesPage = lazy(() => import('./dashboard/MessagesPage'))
const CompanyExpertsPanel = lazy(() => import('./dashboard/CompanyExpertsPanel'))
const ProviderServicesPanel = lazy(() => import('./dashboard/ProviderServicesPanel'))
const DashboardPlansPage = lazy(() => import('./dashboard/DashboardPlansPage'))
const AdminFeedbackPanel = lazy(() => import('./dashboard/AdminFeedbackPanel'))
const AdminReportsPanel = lazy(() => import('./dashboard/AdminReportsPanel'))
const DashboardRedirect = lazy(() => import('./pages/DashboardRedirect'))
const AboutPage = lazy(() => import('./pages/AboutPage'))
const HowItWorksPage = lazy(() => import('./pages/HowItWorksPage'))
const PlansPage = lazy(() => import('./pages/PlansPage'))
const LegalPage = lazy(() => import('./pages/LegalPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const OffersPage = lazy(() => import('./pages/OffersPage'))
const CompanyOnboardingPage = lazy(() => import('./dashboard/OnboardingPages').then((module) => ({ default: module.CompanyOnboardingPage })))
const ExpertOnboardingPage = lazy(() => import('./dashboard/OnboardingPages').then((module) => ({ default: module.ExpertOnboardingPage })))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'))
const ServiceDetailPage = lazy(() => import('./pages/ServiceDetailPage'))
const ProviderProfilePage = lazy(() => import('./pages/ProviderProfilePage'))
const DirectoryLawyerPage = lazy(() => import('./pages/DirectoryLawyerPage'))
const AiChatPage = lazy(() => import('./pages/AiChatPage'))
const CompareLawyersPage = lazy(() => import('./pages/CompareLawyersPage'))
const CommunityPage = lazy(() => import('./pages/CommunityPage'))
const GuidesIndexPage = lazy(() => import('./pages/GuidesIndexPage'))
const GuideDetailPage = lazy(() => import('./pages/GuideDetailPage'))
const ProfessionsPage = lazy(() => import('./pages/ProfessionsPage'))
const AiChatWidget = lazy(() => import('./components/ai/AiChatWidget'))

function CompanyOnboardingRedirect() {
  const { user } = useAuth()
  const roles = user?.roles ?? (user?.role ? [user.role] : [])
  if (roles.includes('company')) {
    return <Navigate to="/dashboard/company/create" replace />
  }
  return <Navigate to="/dashboard/user/create-company" replace />
}

function ExpertOnboardingRedirect() {
  const { user } = useAuth()
  const roles = user?.roles ?? (user?.role ? [user.role] : [])
  if (roles.includes('provider')) {
    return <Navigate to="/dashboard/provider/create" replace />
  }
  return <Navigate to="/dashboard/user/become-expert" replace />
}

/** Floating assistant. The widget itself decides where it shows (the homepage). */
function AssistantBubble() {
  return <AiChatWidget />
}

function HeroRouterProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  return (
    <RouterProvider navigate={navigate} useHref={useHref}>
      <Suspense fallback={<div className="page-center"><p className="muted">{t('notifications.loading')}</p></div>}>
        {children}
      </Suspense>
    </RouterProvider>
  )
}

export default function App() {
  const { t } = useTranslation()
  return (
    <AuthProvider>
      <Toast.Provider
        aria-label={t('notifications.title')}
        className="kk-toast-region"
        placement="top end"
        maxVisibleToasts={3}
        width={360}
      />
      <NotificationProvider>
        <CallProvider>
      <BrowserRouter>
        <ScrollToTop />
        <LocaleSync />
        <HeroRouterProvider>
          <SeoProvider>
          <Routes>
            {/* Public pages: one route per language, built from src/routes/routeMap.ts. */}
            {localizedRoutes('home', <HomePage />)}
            {localizedRoutes('about', <AboutPage />)}
<<<<<<< Updated upstream
            {localizedRoutes('howItWorks', <HowItWorksPage />)}
=======
>>>>>>> Stashed changes
            {localizedRoutes('plans', <PlansPage />)}
            {localizedRoutes('terms', <LegalPage kind="terms" />)}
            {localizedRoutes('privacy', <LegalPage kind="privacy" />)}
            {localizedRoutes('cookies', <LegalPage kind="cookies" />)}
            {localizedRoutes('services', <OffersPage tab="services" />)}
            {localizedRoutes('experts', <OffersPage tab="experts" />)}
            {localizedRoutes('companies', <OffersPage tab="companies" />)}
<<<<<<< Updated upstream
            {localizedRoutes('professions', <ProfessionsPage />)}
            {localizedRoutes('guides', <GuidesIndexPage />)}
            {localizedRoutes('guideDetail', <GuideDetailPage />)}
=======
>>>>>>> Stashed changes
            {localizedRoutes('compare', <CompareLawyersPage />)}
            {localizedRoutes('community', <CommunityPage />)}
            {localizedRoutes('aiAssistant', <AiChatPage />)}
            {localizedRoutes('serviceDetail', <ServiceDetailPage />)}
            {localizedRoutes('provider', <ProviderProfilePage />)}
<<<<<<< Updated upstream
            {localizedRoutes('lawyer', <DirectoryLawyerPage />)}
=======
>>>>>>> Stashed changes

            <Route element={<PublicOnlyRoute />}>
              {localizedRoutes('login', <LoginPage />)}
              {localizedRoutes('register', <RegisterPage />)}
            </Route>

<<<<<<< Updated upstream
            <Route element={<PendingVerificationRoute />}>
              {localizedRoutes('verifyEmail', <VerifyEmailPage />)}
            </Route>

=======
>>>>>>> Stashed changes
            {/* Dashboards stay language-neutral (private, noindex, linked from backend notifications). */}
            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<DashboardRedirect />} />
              <Route path="/dashboard/profile/edit" element={<DashboardShell />}>
                <Route index element={<ProfilePage />} />
              </Route>
              <Route path="/dashboard/onboarding/expert" element={<ExpertOnboardingRedirect />} />
              <Route path="/dashboard/onboarding/company" element={<CompanyOnboardingRedirect />} />
            </Route>

            <Route element={<RoleRoute roles={['user']} />}>
              <Route path="/dashboard/user" element={<DashboardShell />}>
                <Route index element={<UserOverviewPage />} />
                <Route path="requests" element={<UserRequestsPanel />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="ratings" element={<Navigate to="/dashboard/user/requests" replace />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="become-expert" element={<ExpertOnboardingPage />} />
                <Route path="create-company" element={<CompanyOnboardingPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route element={<RoleRoute roles={['provider']} />}>
              <Route path="/dashboard/provider" element={<DashboardShell />}>
                <Route index element={<ProviderOverviewPage />} />
                <Route path="inbox" element={<ProviderInboxPanel />} />
                <Route path="my-requests" element={<UserRequestsPanel />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="services" element={<ProviderServicesPanel />} />
                <Route path="plans" element={<DashboardPlansPage />} />
                <Route path="availability" element={<AvailabilityPanel />} />
                <Route path="ratings" element={<OwnRatingsPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="profile/edit" element={<ProfilePage />} />
                <Route path="create" element={<ExpertOnboardingPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route element={<RoleRoute roles={['company']} />}>
              <Route path="/dashboard/company" element={<DashboardShell />}>
                <Route index element={<CompanyOverviewPage />} />
                <Route path="inbox" element={<ProviderInboxPanel />} />
                <Route path="my-requests" element={<UserRequestsPanel />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="services" element={<ProviderServicesPanel />} />
                <Route path="plans" element={<DashboardPlansPage />} />
                <Route path="experts" element={<CompanyExpertsPanel />} />
                <Route path="availability" element={<AvailabilityPanel />} />
                <Route path="ratings" element={<OwnRatingsPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="profile/edit" element={<ProfilePage />} />
                <Route path="create" element={<CompanyOnboardingPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route element={<RoleRoute roles={['admin']} />}>
              <Route path="/dashboard/admin" element={<DashboardShell />}>
                <Route index element={<AdminOverviewPage />} />
                <Route path="users" element={<AdminUsersPanel />} />
                <Route path="requests" element={<AdminRequestsPanel />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="feedback" element={<AdminFeedbackPanel />} />
                <Route path="reports" element={<AdminReportsPanel />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="profile/edit" element={<ProfilePage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>

            {/* Old URLs (/ofertat, /services/:id, /providers/:uid, /login, …) → localised page; unknown → home. */}
            <Route path="*" element={<LegacyRedirect />} />
          </Routes>
          </SeoProvider>
          <CompareDock />
          <AssistantBubble />
          <CallManagerUI />
        </HeroRouterProvider>
      </BrowserRouter>
        </CallProvider>
      </NotificationProvider>
    </AuthProvider>
  )
}
