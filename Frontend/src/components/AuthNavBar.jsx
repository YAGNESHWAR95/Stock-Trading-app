import { Link, NavLink } from 'react-router-dom'
import { LOGIN_PATH, REGISTER_PATH } from '../constants/routes.js'

export function AuthNavBar() {
  return (
    <header className="auth-top-nav">
      <Link to={LOGIN_PATH} className="auth-brand">
        Paper Desk
      </Link>
      <nav className="auth-top-links" aria-label="Account">
        <NavLink
          to={LOGIN_PATH}
          className={({ isActive }) => (isActive ? 'auth-nav-active' : undefined)}
          end
        >
          Sign in
        </NavLink>
        <span className="auth-top-sep" aria-hidden>
          ·
        </span>
        <NavLink
          to={REGISTER_PATH}
          className={({ isActive }) => (isActive ? 'auth-nav-active' : undefined)}
        >
          Register
        </NavLink>
      </nav>
    </header>
  )
}
