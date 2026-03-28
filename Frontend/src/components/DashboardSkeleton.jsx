import '../app/App.css'

/** Shown while session is restored on `/home` — matches desk layout so there is no blank screen. */
export function DashboardSkeleton() {
  return (
    <div className="shell desk-home dashboard-skeleton" aria-busy="true" aria-label="Loading workspace">
      <header className="desk-masthead">
        <div className="desk-masthead-main">
          <div className="skeleton-line sk-title" style={{ maxWidth: '280px' }} />
          <div className="skeleton-line sk-tag" style={{ marginTop: '0.65rem', maxWidth: '360px' }} />
        </div>
        <div className="desk-masthead-aside">
          <div className="skeleton-line sk-pill" />
        </div>
      </header>

      <section className="stat-grid desk-stats" aria-hidden>
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="stat">
            <div className="skeleton-line sk-stat" style={{ width: '100%' }} />
          </div>
        ))}
      </section>

      <div className="panel chart-panel">
        <div className="panel-title">Loading market data…</div>
        <div className="skeleton-line sk-panel sk-panel-lg" style={{ margin: '0 1rem 1rem' }} />
      </div>

      <div className="layout">
        <div className="layout-main">
          <div className="panel">
            <div className="panel-title">Watchlist</div>
            <div className="skeleton-line sk-panel" style={{ margin: '0 1rem 1rem' }} />
          </div>
        </div>
      </div>
    </div>
  )
}
