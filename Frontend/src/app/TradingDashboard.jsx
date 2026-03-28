import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LOGIN_PATH } from '../constants/routes.js'
import { toast } from 'sonner'
import { ApiError, getEventStreamUrl } from '../api/client/restClient.js'
import { logout as logoutApi } from '../api/client/authApi.js'
import {
  getAnalytics,
  getChart,
  getMarket,
  getOrderBook,
  getTransactions,
  placeOrder,
} from '../api/client/stockApi.js'
import { StockChart } from '../components/StockChart.jsx'
import { useAuthStore } from '../store/authStore.js'
import './App.css'

function fmtMoney(n) {
  if (n == null || Number.isNaN(n)) return '—'
  const sign = n < 0 ? '-' : ''
  const v = Math.abs(n)
  return (
    sign +
    '$' +
    v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  )
}

function fmtPct(n) {
  if (n == null || Number.isNaN(n)) return '—'
  const s = n >= 0 ? '+' : ''
  return s + n.toFixed(2) + '%'
}

function fmtBarInterval(sec) {
  if (sec == null || Number.isNaN(sec)) return ''
  if (sec < 90) return `${Math.round(sec)}s`
  if (sec < 3600) return `${Math.round(sec / 60)} min`
  return `${(sec / 3600).toFixed(1)} h`
}

export default function TradingDashboard() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const logoutStore = useAuthStore((s) => s.logout)

  const liveRef = useRef(null)
  const [connected, setConnected] = useState(false)
  const [quotes, setQuotes] = useState({})
  const [symbols, setSymbols] = useState([])
  const [portfolio, setPortfolio] = useState({ cash: 0, equity: 0, holdings: [] })
  const [analytics, setAnalytics] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [depth, setDepth] = useState({ bids: [], asks: [] })
  const [candles, setCandles] = useState([])
  /** @type {'week' | 'month' | 'year'} */
  const [chartRange, setChartRange] = useState('week')
  const [chartBarSec, setChartBarSec] = useState(45)

  const [symbol, setSymbol] = useState('AAPL')
  const [side, setSide] = useState('buy')
  const [orderType, setOrderType] = useState('market')
  const [qty, setQty] = useState('10')
  const [limitPrice, setLimitPrice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)
  const refreshAnalytics = useCallback(async () => {
    try {
      setAnalytics(await getAnalytics())
    } catch {
      /* SSE may refresh portfolio */
    }
  }, [])

  const refreshDepth = useCallback(async (sym) => {
    try {
      const d = await getOrderBook(sym)
      setDepth({ bids: d.bids || [], asks: d.asks || [] })
    } catch {
      setDepth({ bids: [], asks: [] })
    }
  }, [])

  const refreshTransactions = useCallback(async () => {
    try {
      const j = await getTransactions(60)
      setTransactions(j.items || [])
    } catch {
      /* ignore */
    }
  }, [])

  const loadChart = useCallback(async (sym) => {
    try {
      const j = await getChart(sym, { range: chartRange })
      setCandles(j.candles || [])
      if (typeof j.intervalSec === 'number') setChartBarSec(j.intervalSec)
    } catch {
      setCandles([])
    }
  }, [chartRange])

  useEffect(() => {
    refreshDepth(symbol)
  }, [symbol, refreshDepth])

  useEffect(() => {
    loadChart(symbol)
  }, [symbol, loadChart])

  useEffect(() => {
    const id = setInterval(() => loadChart(symbol), 4000)
    return () => clearInterval(id)
  }, [symbol, chartRange, loadChart])

  useEffect(() => {
    const es = new EventSource(getEventStreamUrl())

    es.onopen = () => setConnected(true)
    es.onerror = () => setConnected(false)

    es.onmessage = (ev) => {
      let msg
      try {
        msg = JSON.parse(ev.data)
      } catch {
        return
      }
      if (msg.type === 'hello') {
        setQuotes(msg.payload?.quotes || {})
        setPortfolio(msg.payload?.portfolio || { cash: 0, equity: 0, holdings: [] })
        refreshAnalytics()
        refreshTransactions()
        return
      }
      if (msg.type === 'tick' && msg.payload?.quotes) {
        setQuotes(msg.payload.quotes)
        return
      }
      if (msg.type === 'portfolio' && msg.payload) {
        setPortfolio(msg.payload)
        refreshAnalytics()
        return
      }
      if (msg.type === 'transaction' && msg.payload) {
        setTransactions((prev) => [msg.payload, ...prev].slice(0, 80))
        return
      }
      if (msg.type === 'trade' || msg.type === 'order_resting') {
        refreshDepth(symbol)
      }
    }

    return () => es.close()
  }, [symbol, refreshAnalytics, refreshDepth, refreshTransactions])

  useEffect(() => {
    getMarket()
      .then((j) => {
        setQuotes((prev) => ({ ...prev, ...(j.quotes || {}) }))
        setSymbols(j.symbols || [])
      })
      .catch(() => {})
  }, [])

  const quoteRows = useMemo(() => {
    return Object.values(quotes).sort((a, b) => a.symbol.localeCompare(b.symbol))
  }, [quotes])

  useEffect(() => {
    const q = quotes[symbol]
    if (q && orderType === 'limit' && !limitPrice) {
      setLimitPrice(String(q.last))
    }
  }, [symbol, quotes, orderType, limitPrice])

  async function handleLogout() {
    try {
      await logoutApi()
    } catch {
      /* still clear client */
    }
    logoutStore()
    toast.success('Signed out')
    navigate(LOGIN_PATH, { replace: true })
  }

  async function onSubmit(e) {
    e.preventDefault()
    setError(null)
    setMessage(null)
    const q = Number(qty)
    if (!Number.isFinite(q) || q <= 0) {
      toast.error('Enter a valid quantity.')
      setError('Enter a valid quantity.')
      liveRef.current?.focus()
      return
    }
    const body = { symbol, side, type: orderType, qty: q }
    if (orderType === 'limit') {
      const lp = Number(limitPrice)
      if (!Number.isFinite(lp) || lp <= 0) {
        toast.error('Enter a valid limit price.')
        setError('Enter a valid limit price.')
        return
      }
      body.limitPrice = lp
    }
    setSubmitting(true)
    try {
      const j = await placeOrder(body)
      const parts = []
      if (j.fills?.length) parts.push(`${j.fills.length} fill${j.fills.length > 1 ? 's' : ''}`)
      if (j.resting) parts.push(`${j.resting.qty} @ ${fmtMoney(j.resting.price)} working`)
      const msgText = parts.length ? parts.join(' · ') : 'Order placed.'
      setMessage(msgText)
      toast.success(msgText)
      refreshDepth(symbol)
      refreshAnalytics()
      loadChart(symbol)
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : err.message || 'Something went wrong.'
      setError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const a = analytics || {}
  const displayName = (user?.name || user?.email || 'Trader').trim()
  const hour = new Date().getHours()
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <main className="shell desk-home" id="main-content" tabIndex={-1}>
      <header className="desk-masthead">
        <div className="desk-masthead-main">
          <div className="desk-brand-row">
            <span className="desk-badge">Paper</span>
            <h1 className="desk-title">Trading desk</h1>
          </div>
          <ul className="desk-pills" aria-label="Desk capabilities">
            <li>Order matching</li>
            <li>Portfolio &amp; P&amp;L</li>
            <li>Live stream</li>
            <li>Transaction log</li>
          </ul>
        </div>
        <div className="desk-masthead-aside">
          <div className={`desk-live live ${connected ? 'on' : ''}`} aria-live="polite">
            <span className="live-dot" aria-hidden />
            {connected ? 'Market live' : 'Reconnecting…'}
          </div>
          <div className="user-bar desk-user-bar">
            <span className="user-email" title={user?.email}>
              {user?.name || user?.email || 'Trader'}
            </span>
            <button type="button" className="btn-ghost desk-logout" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </div>
      </header>

      <section
        className="home-overview desk-overview panel desk-overview--minimal"
        aria-label="Welcome"
      >
        <p className="home-greeting">
          {greeting}, <strong>{displayName}</strong>
        </p>
      </section>

      <section className="stat-grid desk-stats" aria-label="Account summary">
        <div className="stat">
          <span className="stat-label">Equity</span>
          <span className="value">{fmtMoney(portfolio.equity)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Cash</span>
          <span className="value">{fmtMoney(portfolio.cash)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Unrealized</span>
          <span
            className={`value ${(a.unrealizedPnl ?? 0) >= 0 ? 'pos' : 'neg'}`}
          >
            {fmtMoney(a.unrealizedPnl)}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">Realized</span>
          <span className={`value ${(a.realizedPnl ?? 0) >= 0 ? 'pos' : 'neg'}`}>
            {fmtMoney(a.realizedPnl)}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">Day (sim)</span>
          <span className={`value ${(a.daySimulatedPnl ?? 0) >= 0 ? 'pos' : 'neg'}`}>
            {fmtMoney(a.daySimulatedPnl)}
          </span>
        </div>
      </section>

      <div className="panel chart-panel desk-chart">
        <div className="desk-chart-head">
          <div className="desk-chart-title-block">
            <div className="panel-title desk-chart-title-inner">
              <span className="desk-chart-symbol">{symbol}</span>
              <span className="desk-chart-label">Price chart</span>
            </div>
            <p className="desk-chart-interval" aria-live="polite">
              Bar ~ {fmtBarInterval(chartBarSec)} · simulated stream
            </p>
          </div>
          <div
            className="segment desk-chart-range"
            role="group"
            aria-label="Chart observation range"
          >
            <button
              type="button"
              aria-pressed={chartRange === 'week'}
              onClick={() => setChartRange('week')}
            >
              Week
            </button>
            <button
              type="button"
              aria-pressed={chartRange === 'month'}
              onClick={() => setChartRange('month')}
            >
              Month
            </button>
            <button
              type="button"
              aria-pressed={chartRange === 'year'}
              onClick={() => setChartRange('year')}
            >
              Year
            </button>
          </div>
        </div>
        <div className="stock-chart-wrap">
          <StockChart key={`${symbol}-${chartRange}`} candles={candles} />
        </div>
      </div>

      <div className="layout">
        <div className="layout-main">
          <div className="panel desk-panel">
            <div className="panel-title">Watchlist</div>
            <ul className="watch-list" role="listbox" aria-label="Symbols">
              {quoteRows.map((q) => (
                <li key={q.symbol}>
                  <button
                    type="button"
                    className="watch-row"
                    aria-current={symbol === q.symbol ? 'true' : undefined}
                    onClick={() => setSymbol(q.symbol)}
                  >
                    <div>
                      <span className="sym">{q.symbol}</span>
                      <span className="name">{q.name}</span>
                    </div>
                    <div className="nums">
                      <span className="price">{fmtMoney(q.last)}</span>
                      <span
                        className={`chg ${q.changePct >= 0 ? 'up' : 'down'}`}
                      >
                        {fmtPct(q.changePct)}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>

            <div className="depth">
              <div className="depth-col bids">
                <h3>Bid</h3>
                {(depth.bids || []).length === 0 ? (
                  <p className="empty" style={{ padding: '0.5rem 0', margin: 0 }}>
                    No bids
                  </p>
                ) : (
                  depth.bids.map((r, i) => (
                    <div key={`b-${i}`} className="depth-line">
                      <span style={{ color: 'var(--positive)' }}>{fmtMoney(r.price)}</span>
                      <span>{r.qty}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="depth-col asks">
                <h3>Ask</h3>
                {(depth.asks || []).length === 0 ? (
                  <p className="empty" style={{ padding: '0.5rem 0', margin: 0 }}>
                    No asks
                  </p>
                ) : (
                  depth.asks.map((r, i) => (
                    <div key={`a-${i}`} className="depth-line">
                      <span style={{ color: 'var(--negative)' }}>{fmtMoney(r.price)}</span>
                      <span>{r.qty}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="panel holdings-block desk-panel">
            <div className="panel-title">Positions</div>
            {(portfolio.holdings || []).length === 0 ? (
              <p className="empty">No open positions yet.</p>
            ) : (
              portfolio.holdings.map((h) => (
                <div key={h.symbol} className="holding-row">
                  <div className="left">
                    <strong>{h.symbol}</strong>
                    <span>
                      {h.qty} shares · avg {fmtMoney(h.avgCost)}
                    </span>
                  </div>
                  <div className="right">
                    <div>{fmtMoney(h.marketValue)}</div>
                    <div
                      className={`pl ${h.unrealized >= 0 ? 'up' : 'down'}`}
                    >
                      {fmtMoney(h.unrealized)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="panel order-card desk-order desk-panel">
          <div className="panel-title">
            <span className="desk-order-title">Order ticket</span>
            <span className="desk-order-symbol">{symbol}</span>
          </div>

          <div
            className="segment buy-sell"
            role="group"
            aria-label="Buy or sell"
          >
            <button
              type="button"
              data-side="buy"
              aria-pressed={side === 'buy'}
              onClick={() => setSide('buy')}
            >
              Buy
            </button>
            <button
              type="button"
              data-side="sell"
              aria-pressed={side === 'sell'}
              onClick={() => setSide('sell')}
            >
              Sell
            </button>
          </div>

          <div className="segment" role="group" aria-label="Order type">
            <button
              type="button"
              aria-pressed={orderType === 'market'}
              onClick={() => setOrderType('market')}
            >
              Market
            </button>
            <button
              type="button"
              aria-pressed={orderType === 'limit'}
              onClick={() => setOrderType('limit')}
            >
              Limit
            </button>
          </div>

          <form onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="sym">Symbol</label>
              <select
                id="sym"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
              >
                {(symbols.length ? symbols : Object.keys(quotes)).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="qty">Shares</label>
              <input
                id="qty"
                inputMode="decimal"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                autoComplete="off"
              />
            </div>

            {orderType === 'limit' && (
              <div className="field">
                <label htmlFor="lp">Limit price</label>
                <input
                  id="lp"
                  inputMode="decimal"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(e.target.value)}
                  autoComplete="off"
                />
              </div>
            )}

            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Placing…' : side === 'buy' ? 'Buy' : 'Sell'}
            </button>

            <div ref={liveRef} tabIndex={-1} aria-live="polite">
              {error && (
                <p className="feedback error" role="alert">
                  {error}
                </p>
              )}
              {message && !error && <p className="feedback ok">{message}</p>}
            </div>
          </form>
        </div>
      </div>

      <section className="section-below panel desk-panel desk-log" aria-label="Transaction log">
        <div className="panel-title">Transaction log</div>
        <div className="activity">
          {transactions.length === 0 ? (
            <p className="empty">Orders and fills appear here for compliance review.</p>
          ) : (
            transactions.map((t) => (
              <div key={t.id} className="activity-row">
                <time dateTime={new Date(t.ts).toISOString()}>
                  {new Date(t.ts).toLocaleTimeString(undefined, {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </time>
                <div className="detail">
                  <strong>{t.kind.replace(/_/g, ' ')}</strong>
                  {' · '}
                  {[t.symbol, t.side, t.qty != null && `${t.qty} sh`]
                    .filter(Boolean)
                    .join(' ')}
                  {t.price != null && ` @ ${fmtMoney(t.price)}`}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <details className="disclosure desk-disclosure">
        <summary>Platform &amp; security</summary>
        <div className="body">
          <p>
            Simulated market data with event-stream distribution, internal order
            matching with price–time priority, portfolio and multi-metric P&amp;L,
            and a full transaction trail suitable for desk review.
          </p>
          <p>
            Authentication uses an httpOnly session cookie and verified JWTs on
            each request — no long-lived tokens in browser storage.
          </p>
        </div>
      </details>
    </main>
  )
}
