import { Navigate, useLocation } from 'react-router-dom'
import { LOGIN_PATH } from '../constants/routes.js'
import { useAuthStore } from '../store/authStore.js'
import { DashboardSkeleton } from './DashboardSkeleton.jsx'

export function ProtectedRoute({ children }) {
  const location = useLocation()
  const hydrated = useAuthStore((s) => s.hydrated)
  const user = useAuthStore((s) => s.user)

  if (!hydrated) {
    return <DashboardSkeleton />
  }

  if (!user) {
    const returnTo = encodeURIComponent(
      `${location.pathname}${location.search || ''}`
    )
    return <Navigate to={`${LOGIN_PATH}?next=${returnTo}`} replace />
  }

  return children
}
