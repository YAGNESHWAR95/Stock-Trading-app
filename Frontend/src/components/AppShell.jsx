import { Outlet } from 'react-router-dom'
import '../app/layout.css'

export function AppShell() {
  return (
    <div className="app-shell">
      <div className="app-shell-main">
        <Outlet />
      </div>
    </div>
  )
}
