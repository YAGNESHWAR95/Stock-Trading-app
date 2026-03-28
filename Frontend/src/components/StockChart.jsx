import { useEffect, useRef } from 'react'
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  createChart,
} from 'lightweight-charts'

/** Canvas cannot use CSS variables — resolve theme tokens to real colors. */
function cssVar(name, fallback) {
  if (typeof window === 'undefined') return fallback
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return raw || fallback
}

function chartTheme() {
  const isDark = window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? false
  const surface = cssVar('--surface', isDark ? '#1c1c1e' : '#ffffff')
  const textMuted = cssVar('--text-secondary', isDark ? '#98989d' : '#6e6e73')
  const grid =
    isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(60, 60, 67, 0.12)'
  const border =
    isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(60, 60, 67, 0.2)'
  return { surface, textMuted, grid, border, isDark }
}

/**
 * @param {{ candles: Array<{ time: number, open: number, high: number, low: number, close: number }> }} props
 */
export function StockChart({ candles }) {
  const containerRef = useRef(null)
  const chartRef = useRef(null)
  const seriesRef = useRef(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const t = chartTheme()
    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: t.surface },
        textColor: t.textMuted,
      },
      grid: {
        vertLines: { color: t.grid },
        horzLines: { color: t.grid },
      },
      width: el.clientWidth,
      height: 300,
      crosshair: { mode: CrosshairMode.Normal },
      timeScale: { borderColor: t.border },
      rightPriceScale: { borderColor: t.border },
    })

    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#34c759',
      downColor: '#ff3b30',
      borderVisible: false,
      wickUpColor: '#34c759',
      wickDownColor: '#ff3b30',
    })

    chartRef.current = chart
    seriesRef.current = series

    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0) {
        chart.applyOptions({ width: el.clientWidth })
      }
    })
    ro.observe(el)

    return () => {
      ro.disconnect()
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
    }
  }, [])

  useEffect(() => {
    const series = seriesRef.current
    const chart = chartRef.current
    if (!series || !candles?.length) return
    series.setData(
      candles.map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    )
    chart?.timeScale().fitContent()
  }, [candles])

  return <div ref={containerRef} className="stock-chart-wrap" />
}
