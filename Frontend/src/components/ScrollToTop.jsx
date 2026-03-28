import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'

/** Keeps each route change from leaving the viewport scrolled mid-page. */
export function ScrollToTop() {
  const { pathname } = useLocation()

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}
