import { Navigate, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { UserRole } from '../api/auth'
import { useAuth } from './AuthContext'
import { getDashboardPath, resolveActiveContext } from '../utils/dashboardPath'
import { routePath } from '../routes/routeMap'
<<<<<<< Updated upstream

function Loading() {
  const { t } = useTranslation()
  return (
    <div className="page-center">
      <p className="muted">{t('notifications.loading')}</p>
    </div>
  )
}

export function ProtectedRoute() {
  const { user, pendingVerification, loading } = useAuth()
=======

export function ProtectedRoute() {
  const { user, loading } = useAuth()
>>>>>>> Stashed changes
  const { t } = useTranslation()

  if (loading) {
    return (
      <div className="page-center">
        <p className="muted">{t('notifications.loading')}</p>
      </div>
    )
  }

<<<<<<< Updated upstream
  if (pendingVerification) return <Navigate to={routePath('verifyEmail')} replace />
=======
>>>>>>> Stashed changes
  if (!user) return <Navigate to={routePath('login')} replace />
  return <Outlet />
}

export function RoleRoute({ roles }: { roles: UserRole[] }) {
<<<<<<< Updated upstream
  const { user, pendingVerification, loading } = useAuth()
=======
  const { user, loading } = useAuth()
>>>>>>> Stashed changes
  const { t } = useTranslation()

  if (loading) {
    return (
      <div className="page-center">
        <p className="muted">{t('notifications.loading')}</p>
      </div>
    )
  }

<<<<<<< Updated upstream
  if (pendingVerification) return <Navigate to={routePath('verifyEmail')} replace />
=======
>>>>>>> Stashed changes
  if (!user) return <Navigate to={routePath('login')} replace />
  const userRoles = user.roles ?? ['user']
  if (!roles.some((role) => userRoles.includes(role))) {
    return <Navigate to={getDashboardPath(resolveActiveContext(user))} replace />
  }
  return <Outlet />
}

export function PublicOnlyRoute() {
<<<<<<< Updated upstream
  const { user, pendingVerification, loading } = useAuth()
=======
  const { user, loading } = useAuth()
>>>>>>> Stashed changes
  const { t } = useTranslation()

  if (loading) {
    return (
      <div className="page-center">
        <p className="muted">{t('notifications.loading')}</p>
      </div>
    )
  }

  if (pendingVerification) return <Navigate to={routePath('verifyEmail')} replace />
  if (user) return <Navigate to={getDashboardPath(resolveActiveContext(user))} replace />
  return <Outlet />
}

/** The email verification screen: only for a signed-in account whose sign-up verification is still pending. */
export function PendingVerificationRoute() {
  const { user, pendingVerification, loading } = useAuth()
  if (loading && !pendingVerification) return <Loading />
  if (user) return <Navigate to={getDashboardPath(resolveActiveContext(user))} replace />
  if (!pendingVerification) return <Navigate to={routePath('login')} replace />
  return <Outlet />
}
