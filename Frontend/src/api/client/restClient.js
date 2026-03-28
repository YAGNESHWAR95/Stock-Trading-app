/**
 * REST client — sends cookies (httpOnly session) with every request.
 */
import { useAuthStore } from '../../store/authStore.js'

const RAW_BASE = import.meta.env.VITE_API_BASE_URL ?? ''
export const apiBaseUrl = String(RAW_BASE).replace(/\/$/, '')

function buildUrl(path) {
  const p = path.startsWith('/') ? path : `/${path}`
  return apiBaseUrl ? `${apiBaseUrl}${p}` : p
}

export class ApiError extends Error {
  constructor(message, status, body) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

function shouldClearSessionOn401(path) {
  if (path.includes('/api/auth/login') || path.includes('/api/auth/register')) {
    return false
  }
  return true
}

/**
 * @param {string} path
 * @param {RequestInit & { json?: unknown }} [init]
 */
export async function request(path, init = {}) {
  const { json, headers: hdr, ...rest } = init
  const headers = new Headers(hdr)

  let body = rest.body
  if (json !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(json)
  }

  const res = await fetch(buildUrl(path), {
    ...rest,
    headers,
    body,
    credentials: 'include',
  })

  const text = await res.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!res.ok) {
    if (res.status === 401 && shouldClearSessionOn401(path)) {
      useAuthStore.getState().logout()
    }
    const msg =
      (data && typeof data === 'object' && (data.error || data.message)) ||
      res.statusText ||
      'Request failed'
    throw new ApiError(msg, res.status, data)
  }

  return data
}

export function get(path, init) {
  return request(path, { ...init, method: 'GET' })
}

export function post(path, json, init) {
  return request(path, { ...init, method: 'POST', json })
}

/** SSE — cookies sent automatically for same-origin. */
export function getEventStreamUrl() {
  return buildUrl('/api/stream')
}
