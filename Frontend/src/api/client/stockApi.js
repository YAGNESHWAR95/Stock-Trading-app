import { get, post } from './restClient.js'

export function getHealth() {
  return get('/api/health')
}

export function getMarket() {
  return get('/api/market')
}

/**
 * Public OHLC series for candlestick chart.
 * @param {string} symbol
 * @param {{ range?: 'week' | 'month' | 'year', limit?: number }} [opts]
 */
export function getChart(symbol, opts = {}) {
  const q = new URLSearchParams()
  if (opts.range) q.set('range', opts.range)
  if (opts.limit != null) q.set('limit', String(opts.limit))
  const qs = q.toString()
  return get(`/api/chart/${encodeURIComponent(symbol)}${qs ? `?${qs}` : ''}`)
}

export function getPortfolio() {
  return get('/api/portfolio')
}

export function getAnalytics() {
  return get('/api/analytics')
}

export function getTransactions(limit = 100) {
  const q = new URLSearchParams({ limit: String(limit) })
  return get(`/api/transactions?${q}`)
}

export function getOrderBook(symbol) {
  return get(`/api/orderbook/${encodeURIComponent(symbol)}`)
}

/**
 * @param {{ symbol: string, side: 'buy'|'sell', type: 'market'|'limit', qty: number, limitPrice?: number }} order
 */
export function placeOrder(order) {
  return post('/api/orders', order)
}
