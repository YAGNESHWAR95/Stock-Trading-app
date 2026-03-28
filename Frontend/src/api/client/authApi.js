import { get, post } from './restClient.js'

export function login(body) {
  return post('/api/auth/login', body)
}

export function register(body) {
  return post('/api/auth/register', body)
}

export function logout() {
  return post('/api/auth/logout', {})
}

export function getMe() {
  return get('/api/auth/me')
}
