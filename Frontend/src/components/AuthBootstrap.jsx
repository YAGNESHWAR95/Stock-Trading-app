import { useEffect } from 'react'
import { useAuthStore } from '../store/authStore.js'

/** Validates httpOnly session on load / refresh via GET /api/auth/me */
export function AuthBootstrap() {
  const setUser = useAuthStore((s) => s.setUser)
  const setHydrated = useAuthStore((s) => s.setHydrated)

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then(async (r) => {
        if (r.ok) {
          const j = await r.json()
          setUser(j.user)
        } else {
          setUser(null)
        }
      })
      .catch(() => setUser(null))
      .finally(() => setHydrated(true))
  }, [setUser, setHydrated])

  return null
}
