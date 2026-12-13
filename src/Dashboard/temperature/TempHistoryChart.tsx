import { useMemo, lazy, Suspense, useState } from "react"
import type { TempPoint } from "../hooks/useTemperatureSocket"
import { toColombiaWall } from "../hooks/useColombiaTimestamp"
import { useDashboardTheme } from "../contexts/DashboardThemeContext"
import { hexToRgba, type DashboardThemePalette } from "@/types/shared-appearance"

const PlotlyChart = lazy(() => import("@/components/PlotlyChart"))

interface TempHistoryChartProps {
  history: TempPoint[]
  low?: number
  high?: number
  defaultWindow?: number
}

const PLOTLY_CONFIG = { displayModeBar: false, responsive: true }

const PAD = 0.15
const WINDOW_OPTIONS = [10, 25, 50, 100, 200] as const

const buildShapes = (low: number, high: number, palette: DashboardThemePalette) => [
  { type: "rect" as const, xref: "paper" as const, yref: "y" as const, x0: 0, x1: 1, y0: low, y1: high, fillcolor: hexToRgba(palette.chartOk, 0.08), line: { width: 0 }, layer: "below" as const },
  { type: "rect" as const, xref: "paper" as const, yref: "y" as const, x0: 0, x1: 1, y0: high, y1: high + 8, fillcolor: hexToRgba(palette.chartDanger, 0.06), line: { width: 0 }, layer: "below" as const },
  { type: "line" as const, xref: "paper" as const, x0: 0, x1: 1, y0: low, y1: low, line: { color: palette.chartOk, width: 1, dash: "dash" as const } },
  { type: "line" as const, xref: "paper" as const, x0: 0, x1: 1, y0: high, y1: high, line: { color: palette.chartDanger, width: 1, dash: "dash" as const } },
]

export const TempHistoryChart = ({ history, low = 2, high = 6, defaultWindow = 50 }: TempHistoryChartProps) => {
  const palette = useDashboardTheme()
  const [windowSize, setWindowSize] = useState<number>(defaultWindow)
  const [offset, setOffset] = useState(0)

  const total = history.length
  const maxOffset = Math.max(0, total - windowSize)

  const clampedOffset = Math.min(offset, maxOffset)
  const visible = useMemo(() => {
    if (total <= windowSize) return history
    const start = Math.max(0, total - windowSize - clampedOffset)
    const end = start + windowSize
    return history.slice(start, end)
  }, [history, windowSize, clampedOffset, total])

  const windowLabel = total <= windowSize ? `${total} pts` : `${visible.length} / ${total}`

  const layout = useMemo(() => {
    const temps = visible.map((p) => p.temp)
    const dataMin = temps.length ? Math.min(...temps) : low
    const dataMax = temps.length ? Math.max(...temps) : high
    const range = dataMax - dataMin || 1
    const yMin = Math.min(low, dataMin - range * PAD)
    const yMax = Math.max(high, dataMax + range * PAD)
    return {
      margin: { l: 48, r: 12, t: 8, b: 36 },
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      font: { color: palette.text, size: 10 },
      xaxis: {
        showgrid: false,
        tickfont: { size: 9, color: palette.axis },
        linecolor: palette.border,
        title: { text: "", font: { size: 10 } },
        rangeslider: { visible: false },
      },
      yaxis: {
        showgrid: true,
        gridcolor: palette.grid,
        tickfont: { size: 9, color: palette.axis },
        linecolor: palette.border,
        title: { text: "°C", font: { size: 10, color: palette.axis } },
        range: [yMin, yMax],
      },
      shapes: buildShapes(low, high, palette),
      legend: { font: { size: 10, color: palette.muted } },
      hoverlabel: {
        bgcolor: palette.surface,
        bordercolor: palette.border,
        font: { color: palette.text },
      },
    }
  }, [visible, low, high, palette])

  const trace = useMemo(() => {
    if (visible.length < 2) return null
    return {
      type: "scatter" as const,
      mode: "lines" as const,
      line: { color: palette.widgetAccent, width: 2 },
      fill: "tozeroy" as const,
      fillcolor: palette.accentFill,
      x: visible.map((p) => toColombiaWall(p.time)),
      y: visible.map((p) => p.temp),
    }
  }, [visible, palette])

  const handleWindowChange = (v: number) => {
    setWindowSize(v)
    setOffset(0)
  }

  return (
    <div className="h-full rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-surface)] p-4 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <p className="text-xs uppercase tracking-[0.3em] text-[var(--widget-muted)]">Histórico Temperatura — {windowLabel}</p>
        <div className="flex items-center gap-2">
          <label className="text-[10px] uppercase tracking-[0.1em] text-[var(--widget-muted)]">Ventana:</label>
          <select value={windowSize} onChange={(e) => handleWindowChange(Number(e.target.value))} className="rounded-md border border-[var(--widget-border)] bg-[var(--widget-surface)] px-2 py-1 text-xs text-[var(--widget-text)]" style={{ colorScheme: palette.isDark ? "dark" : "light" }}>
            {WINDOW_OPTIONS.map((n) => <option key={n} value={n}>{n} puntos</option>)}
          </select>
          <span className="text-[10px] text-[var(--widget-subtle)]">límites {low}–{high}°C</span>
        </div>
      </div>

      {total > windowSize && (
        <div className="flex items-center gap-2 mb-3">
          <span className="text-[10px] text-[var(--widget-muted)] whitespace-nowrap">Más antiguo</span>
          <input type="range" min={0} max={maxOffset} value={clampedOffset} onChange={(e) => setOffset(Number(e.target.value))} className="flex-1 accent-[var(--widget-accent)] h-1" />
          <span className="text-[10px] text-[var(--widget-muted)] whitespace-nowrap">Reciente</span>
          <button type="button" onClick={() => setOffset(0)} className="text-[10px] px-2 py-1 rounded bg-[var(--widget-accent)] text-[var(--widget-on-accent)] hover:bg-[var(--widget-accent-strong)]">Actual</button>
        </div>
      )}

      <div className="h-[220px]">
        {trace ? (
          <Suspense fallback={<div className="w-full h-full bg-[var(--widget-surface-alt)] rounded-lg animate-pulse" />}>
            <PlotlyChart data={[trace]} layout={layout} config={PLOTLY_CONFIG} style={{ width: "100%", height: "100%" }} />
          </Suspense>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-sm text-[var(--widget-muted)]">
            {history.length === 0 ? "Sin datos históricos" : "Datos insuficientes para graficar"}
          </div>
        )}
      </div>
    </div>
  )
}
