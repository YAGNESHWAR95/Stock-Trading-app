import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { AuthNavBar } from '../components/AuthNavBar.jsx'
import { GoogleSignInButton } from '../components/GoogleSignInButton.jsx'
import { login } from '../api/client/authApi.js'
import { HOME_PATH, LOGIN_PATH, REGISTER_PATH, safeReturnPath } from '../constants/routes.js'
import { useAuthStore } from '../store/authStore.js'
import './auth.css'

export default function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const hydrated = useAuthStore((s) => s.hydrated)
  const sessionUser = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  useEffect(() => {
    const oauth = searchParams.get('oauth')
    if (oauth === 'error') {
      toast.error('Google sign-in failed. Check configuration or try email.')
      navigate({ pathname: LOGIN_PATH, search: '' }, { replace: true })
    } else if (oauth === 'unconfigured') {
      toast.error('Google sign-in is not configured. Add GOOGLE_CLIENT_ID to the server .env.')
      navigate({ pathname: LOGIN_PATH, search: '' }, { replace: true })
    }
  }, [searchParams, navigate])

  async function onSubmit(e) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    try {
      const j = await login({ email, password })
      setUser(j.user)
      toast.success('Welcome back')
      navigate(safeReturnPath(searchParams.get('next')), { replace: true })
    } catch (ex) {
      const msg = ex?.message || 'Sign in failed'
      setErr(msg)
      toast.error(msg)
    } finally {
      setBusy(false)
    }
  }

  if (hydrated && sessionUser) {
    return <Navigate to={HOME_PATH} replace />
  }

  const sessionPending = !hydrated
  const nextRaw = searchParams.get('next')
  const registerHref = nextRaw
    ? `${REGISTER_PATH}?next=${encodeURIComponent(nextRaw)}`
    : REGISTER_PATH

  return (
    <div className="auth-page">
      <AuthNavBar />
      <div className="auth-shell">
        <div className="auth-card">
          <h1>Sign in</h1>
          <p className="lead">Institutional paper trading simulator</p>
          {sessionPending && (
            <div className="auth-hydrate-banner" role="status">
              <span className="auth-hydrate-dot" aria-hidden />
              Checking your session…
            </div>
          )}
          {err && <div className="auth-error">{err}</div>}
          <GoogleSignInButton busy={busy} disabled={sessionPending} />
          <div className="auth-divider">or</div>
          <form onSubmit={onSubmit}>
            <div className="auth-field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={sessionPending}
              />
            </div>
            <div className="auth-field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={sessionPending}
              />
            </div>
            <button type="submit" className="auth-submit" disabled={busy || sessionPending}>
              {busy ? 'Signing in…' : 'Continue'}
            </button>
          </form>
          <p className="auth-footer">
            New here? <Link to={registerHref}>Create an account</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
