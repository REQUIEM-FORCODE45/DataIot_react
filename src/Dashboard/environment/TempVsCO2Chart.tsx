import { useMemo, lazy, Suspense } from "react"
import type { EnvPoint } from "../hooks/useEnvironmentSocket"
import { toColombiaWall } from "../hooks/useColombiaTimestamp"
import { useDashboardTheme } from "../contexts/DashboardThemeContext"

const PlotlyChart = lazy(() => import("@/components/PlotlyChart"))

interface TempVsCO2ChartProps {
  history: EnvPoint[]
}

const PLOTLY_CONFIG = { displayModeBar: false, responsive: true }

export const TempVsCO2Chart = ({ history }: TempVsCO2ChartProps) => {
  const palette = useDashboardTheme()

  const layout = useMemo(() => ({
    margin: { l: 48, r: 48, t: 8, b: 36 },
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
      title: { text: "°C", font: { size: 10, color: palette.widgetAccent } },
    },
    yaxis2: {
      overlaying: "y" as const,
      side: "right" as const,
      showgrid: false,
      tickfont: { size: 9, color: palette.axis },
      title: { text: "CO₂ ppm", font: { size: 10, color: palette.chartWarn } },
    },
    legend: { orientation: "h" as const, y: 1.08, font: { size: 10, color: palette.muted } },
    hoverlabel: {
      bgcolor: palette.surface,
      bordercolor: palette.border,
      font: { color: palette.text },
    },
  }), [palette])

  const traces = useMemo(() => {
    if (history.length < 2) return null
    const validPoints = history.filter((p) => p.temp > 0 && p.co2 > 0)
    if (validPoints.length < 2) return null
    return [
      {
        type: "scatter" as const,
        mode: "lines" as const,
        name: "Temperatura",
        line: { color: palette.widgetAccent, width: 2 },
        x: validPoints.map((p) => toColombiaWall(p.time)),
        y: validPoints.map((p) => p.temp),
        yaxis: "y" as const,
      },
      {
        type: "scatter" as const,
        mode: "lines" as const,
        name: "CO₂",
        line: { color: palette.chartWarn, width: 2 },
        x: validPoints.map((p) => toColombiaWall(p.time)),
        y: validPoints.map((p) => p.co2),
        yaxis: "y2" as const,
      },
    ]
  }, [history, palette])

  return (
    <div className="h-full rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-surface)] p-4 flex flex-col">
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--widget-muted)] mb-3">Correlación Temperatura vs CO₂</p>
      <div className="h-[260px]">
        {traces ? (
          <Suspense fallback={<div className="w-full h-full bg-[var(--widget-surface-alt)] rounded-lg animate-pulse" />}>
            <PlotlyChart data={traces} layout={layout} config={PLOTLY_CONFIG} style={{ width: "100%", height: "100%" }} />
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
