import { useMemo, lazy, Suspense } from "react"
import type { EnergyData } from "../hooks/useEnergySocket"
import { useDashboardTheme } from "../contexts/DashboardThemeContext"

const PlotlyChart = lazy(() => import("@/components/PlotlyChart"))

interface PowerSummaryProps {
  data: EnergyData
}

const PLOTLY_CONFIG = { displayModeBar: false, responsive: true }

export const PowerSummary = ({ data }: PowerSummaryProps) => {
  const palette = useDashboardTheme()

  const layout = useMemo(() => ({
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
      title: { text: "VA / W / VAR", font: { size: 10, color: palette.axis } },
    },
    barmode: "group" as const,
    legend: { orientation: "h" as const, y: 1.08, font: { size: 10, color: palette.muted } },
    hoverlabel: {
      bgcolor: palette.surface,
      bordercolor: palette.border,
      font: { color: palette.text },
    },
  }), [palette])

  const trace = useMemo(() => [
    {
      type: "bar" as const,
      name: "Aparente (ST)",
      x: ["Potencia"],
      y: [data.st],
      marker: { color: palette.widgetAccent },
    },
    {
      type: "bar" as const,
      name: "Activa (PT)",
      x: ["Potencia"],
      y: [data.pt],
      marker: { color: palette.chartOk },
    },
    {
      type: "bar" as const,
      name: "Reactiva (QT)",
      x: ["Potencia"],
      y: [data.qt],
      marker: { color: palette.chartWarn },
    },
  ], [data, palette])

  return (
    <div className="h-full rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-surface)] p-4 flex flex-col">
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--widget-muted)] mb-3">Triángulo de Potencias</p>
      <div className="h-[220px]">
        <Suspense fallback={<div className="w-full h-full bg-[var(--widget-surface-alt)] rounded-lg animate-pulse" />}>
          <PlotlyChart data={trace} layout={layout} config={PLOTLY_CONFIG} style={{ width: "100%", height: "100%" }} />
        </Suspense>
      </div>
    </div>
  )
}
