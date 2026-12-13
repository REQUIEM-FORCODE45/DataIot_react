import { useMemo, lazy, Suspense, useState } from "react"
import type { VoltagePoint } from "../hooks/useEnergySocket"
import { toColombiaWall } from "../hooks/useColombiaTimestamp"
import { useDashboardTheme } from "../contexts/DashboardThemeContext"

const PlotlyChart = lazy(() => import("@/components/PlotlyChart"))

interface VoltageChartProps {
  history: VoltagePoint[]
  currentVa: number
  currentVb: number
  currentVc: number
}

const PLOTLY_CONFIG = { displayModeBar: false, responsive: true }
const WINDOW_OPTIONS = [25, 50, 100, 200] as const
const PAD = 0.08

export const VoltageChart = ({ history, currentVa, currentVb, currentVc }: VoltageChartProps) => {
  const palette = useDashboardTheme()
  const [windowSize, setWindowSize] = useState<number>(50)
  const [offset, setOffset] = useState(0)
  const total = history.length
  const maxOffset = Math.max(0, total - windowSize)
  const clampedOffset = Math.min(offset, maxOffset)
  const visible = useMemo(() => {
    if (total <= windowSize) return history
    const start = Math.max(0, total - windowSize - clampedOffset)
    return history.slice(start, start + windowSize)
  }, [history, windowSize, clampedOffset, total])

  const windowLabel = total <= windowSize ? `${total} pts` : `${visible.length} / ${total}`

  const layout = useMemo(() => {
    const allVals = visible.flatMap((p) => [p.va, p.vb, p.vc])
    const dataMin = allVals.length ? Math.min(...allVals) : 110
    const dataMax = allVals.length ? Math.max(...allVals) : 130
    const range = dataMax - dataMin || 1
    const yMin = Math.max(0, dataMin - range * PAD)
    const yMax = dataMax + range * PAD
    return {
      margin: { l: 48, r: 12, t: 8, b: 36 },
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      font: { color: palette.text, size: 10 },
      xaxis: {
        showgrid: false,
        tickfont: { size: 9, color: palette.axis },
        linecolor: palette.border,
      },
      yaxis: {
        showgrid: true,
        gridcolor: palette.grid,
        tickfont: { size: 9, color: palette.axis },
        linecolor: palette.border,
        title: { text: "V", font: { size: 10, color: palette.axis } },
        range: [yMin, yMax],
      },
      legend: { orientation: "h" as const, y: 1.08, font: { size: 10, color: palette.muted } },
      hoverlabel: {
        bgcolor: palette.surface,
        bordercolor: palette.border,
        font: { color: palette.text },
      },
    }
  }, [visible, palette])

  const traces = useMemo(() => {
    if (visible.length < 2) return null
    const x = visible.map((p) => toColombiaWall(p.time))
    return [
      { type: "scatter" as const, mode: "lines" as const, name: "VA", x, y: visible.map((p) => p.va), line: { color: palette.widgetAccent, width: 2 } },
      { type: "scatter" as const, mode: "lines" as const, name: "VB", x, y: visible.map((p) => p.vb), line: { color: palette.chartWarn, width: 2 } },
      { type: "scatter" as const, mode: "lines" as const, name: "VC", x, y: visible.map((p) => p.vc), line: { color: palette.chartInfo, width: 2 } },
    ]
  }, [visible, palette])

  return (
    <div className="h-full rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-surface)] p-4 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-[var(--widget-muted)]">Tensiones de Fase — {windowLabel}</p>
          <p className="text-[11px] text-[var(--widget-muted)]">VA <span className="font-semibold text-[var(--widget-accent)]">{currentVa.toFixed(1)}V</span> · VB <span className="font-semibold text-[var(--state-warn)]">{currentVb.toFixed(1)}V</span> · VC <span className="font-semibold text-[var(--state-info)]">{currentVc.toFixed(1)}V</span></p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[10px] uppercase tracking-[0.1em] text-[var(--widget-muted)]">Ventana:</label>
          <select value={windowSize} onChange={(e) => { setWindowSize(Number(e.target.value)); setOffset(0) }} className="rounded-md border border-[var(--widget-border)] bg-[var(--widget-surface)] px-2 py-1 text-xs text-[var(--widget-text)]" style={{ colorScheme: palette.isDark ? "dark" : "light" }}>
            {WINDOW_OPTIONS.map((n) => <option key={n} value={n}>{n} puntos</option>)}
          </select>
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
        {traces ? (
          <Suspense fallback={<div className="w-full h-full bg-[var(--widget-surface-alt)] rounded-lg animate-pulse" />}>
            <PlotlyChart data={traces} layout={layout} config={PLOTLY_CONFIG} style={{ width: "100%", height: "100%" }} />
          </Suspense>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-[var(--widget-muted)]">{history.length === 0 ? "Sin datos de tensiones" : "Datos insuficientes"}</div>
        )}
      </div>
    </div>
  )
}
