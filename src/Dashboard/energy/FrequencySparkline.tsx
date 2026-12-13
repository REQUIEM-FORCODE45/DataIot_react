import { useMemo, lazy, Suspense } from "react"
import type { EnergyPoint } from "../hooks/useEnergySocket"
import { toColombiaWall } from "../hooks/useColombiaTimestamp"
import { useDashboardTheme } from "../contexts/DashboardThemeContext"

const PlotlyChart = lazy(() => import("@/components/PlotlyChart"))

interface FrequencySparklineProps {
  history: EnergyPoint[]
  currentFrequency: number
}

const PLOTLY_CONFIG = { displayModeBar: false, responsive: true }

export const FrequencySparkline = ({ history, currentFrequency }: FrequencySparklineProps) => {
  const palette = useDashboardTheme()

  const layout = useMemo(() => ({
    margin: { l: 8, r: 8, t: 4, b: 8 },
    paper_bgcolor: "transparent",
    plot_bgcolor: "transparent",
    font: { color: palette.muted, size: 10 },
    xaxis: {
      showgrid: false,
      showticklabels: false,
      zeroline: false,
      linecolor: "transparent",
    },
    yaxis: {
      showgrid: false,
      showticklabels: false,
      zeroline: false,
      range: [59.8, 60.2],
      linecolor: "transparent",
    },
    hoverlabel: {
      bgcolor: palette.surface,
      bordercolor: palette.border,
      font: { color: palette.text },
    },
  }), [palette])

  const trace = useMemo(() => {
    if (history.length < 2) return null
    return {
      type: "scatter" as const,
      mode: "lines" as const,
      line: { color: palette.widgetAccent, width: 2, shape: "spline" as const },
      x: history.map((p) => toColombiaWall(p.time)),
      y: history.map((p) => p.frequency),
      fill: "tozeroy" as const,
      fillcolor: palette.accentFill,
    }
  }, [history, palette])

  const statusColor = currentFrequency >= 59.9 && currentFrequency <= 60.1 ? "text-[var(--state-ok)]" : "text-[var(--state-warn)]"

  return (
    <div className="h-full rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-surface)] p-4 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-2">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-[var(--widget-muted)]">Frecuencia de Red</p>
          <p className={`text-2xl font-bold ${statusColor}`}>{currentFrequency.toFixed(2)} <span className="text-sm font-normal text-[var(--widget-muted)]">Hz</span></p>
        </div>
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${currentFrequency >= 59.9 && currentFrequency <= 60.1 ? "bg-[var(--state-ok-soft)] text-[var(--state-ok)]" : "bg-[var(--state-warn-soft)] text-[var(--state-warn)]"}`}>
          {currentFrequency >= 59.9 && currentFrequency <= 60.1 ? "Estable" : "Fuera de rango"}
        </span>
      </div>
      <div className="h-[80px]">
        {trace ? (
          <Suspense fallback={<div className="w-full h-full bg-[var(--widget-surface-alt)] rounded-lg animate-pulse" />}>
            <PlotlyChart data={[trace]} layout={layout} config={PLOTLY_CONFIG} style={{ width: "100%", height: "100%" }} />
          </Suspense>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-[var(--widget-muted)]">Esperando datos...</div>
        )}
      </div>
    </div>
  )
}
