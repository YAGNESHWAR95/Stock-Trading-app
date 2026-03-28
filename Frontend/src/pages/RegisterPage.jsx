import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { AuthNavBar } from '../components/AuthNavBar.jsx'
import { GoogleSignInButton } from '../components/GoogleSignInButton.jsx'
import { register } from '../api/client/authApi.js'
import { HOME_PATH, LOGIN_PATH, safeReturnPath } from '../constants/routes.js'
import { useAuthStore } from '../store/authStore.js'
import './auth.css'

export default function RegisterPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const hydrated = useAuthStore((s) => s.hydrated)
  const sessionUser = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  async function onSubmit(e) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    try {
      const j = await register({ name, email, password })
      setUser(j.user)
      toast.success('Account created')
      navigate(safeReturnPath(searchParams.get('next')), { replace: true })
    } catch (ex) {
      const msg = ex?.message || 'Registration failed'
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
  const loginHref = nextRaw
    ? `${LOGIN_PATH}?next=${encodeURIComponent(nextRaw)}`
    : LOGIN_PATH

  return (
    <div className="auth-page">
      <AuthNavBar />
      <div className="auth-shell">
        <div className="auth-card">
          <h1>Create account</h1>
          <p className="lead">Secure session · httpOnly cookie</p>
          {sessionPending && (
            <div className="auth-hydrate-banner" role="status">
              <span className="auth-hydrate-dot" aria-hidden />
              Checking your session…
            </div>
          )}
          {err && <div className="auth-error">{err}</div>}
          <GoogleSignInButton busy={busy} disabled={sessionPending} />
          <div className="auth-divider">or register with email</div>
          <form onSubmit={onSubmit}>
            <div className="auth-field">
              <label htmlFor="name">Name (optional)</label>
              <input
                id="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={sessionPending}
              />
            </div>
            <div className="auth-field">
              <label htmlFor="reg-email">Email</label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={sessionPending}
              />
            </div>
            <div className="auth-field">
              <label htmlFor="reg-password">Password</label>
              <input
                id="reg-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                disabled={sessionPending}
              />
            </div>
            <button type="submit" className="auth-submit" disabled={busy || sessionPending}>
              {busy ? 'Creating…' : 'Register'}
            </button>
          </form>
          <p className="auth-footer">
            Already have an account? <Link to={loginHref}>Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
