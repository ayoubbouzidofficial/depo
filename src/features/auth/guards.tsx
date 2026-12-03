import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth'
import { FullScreenSpinner } from '../../components/ui/Spinner'

/** Only logged-in users get through; others go to /login. */
export function RequireAuth() {
  const { session, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <FullScreenSpinner />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}

/** Login/sign-up pages: logged-in users are sent to the app instead. */
export function PublicOnly() {
  const { session, ready } = useAuth()
  if (!ready) return <FullScreenSpinner />
  if (session) return <Navigate to="/" replace />
  return <Outlet />
}
