import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AppShell } from '../components/AppShell.jsx'
import { AuthBootstrap } from '../components/AuthBootstrap.jsx'
import { ProtectedRoute } from '../components/ProtectedRoute.jsx'
import { ScrollToTop } from '../components/ScrollToTop.jsx'
import { HOME_PATH } from '../constants/routes.js'
import LoginPage from '../pages/LoginPage.jsx'
import RegisterPage from '../pages/RegisterPage.jsx'
import TradingDashboard from './TradingDashboard.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthBootstrap />
      <Toaster
        position="top-center"
        richColors
        closeButton
        toastOptions={{
          classNames: {
            error: 'toast-error',
          },
        }}
      />
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<Navigate to={HOME_PATH} replace />} />
          <Route
            path={HOME_PATH}
            element={
              <ProtectedRoute>
                <TradingDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to={HOME_PATH} replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
