/** Main app URL after sign-in (trading desk). */
export const HOME_PATH = '/home'

export const LOGIN_PATH = '/login'
export const REGISTER_PATH = '/register'

/**
 * Only in-app paths under home (prevents open redirects after login).
 * @param {string | null} next
 */
export function safeReturnPath(next) {
  if (next == null || typeof next !== 'string') return HOME_PATH
  const t = next.trim()
  if (!t.startsWith('/') || t.startsWith('//')) return HOME_PATH
  if (t === HOME_PATH || t.startsWith(`${HOME_PATH}/`)) return t
  if (t === '/') return HOME_PATH
  return HOME_PATH
}
