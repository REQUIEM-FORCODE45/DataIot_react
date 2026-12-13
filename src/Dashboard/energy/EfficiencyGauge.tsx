import { useMemo } from "react"
import { GaugeMeter } from "../components/GaugeMeter"
import { useDashboardTheme } from "../contexts/DashboardThemeContext"
import type { EnergyData } from "../hooks/useEnergySocket"

interface EfficiencyGaugeProps {
  data: EnergyData
}

const MiniFPCard = ({ label, value }: { label: string; value: number }) => {
  const color = value >= 0.92 ? "text-[var(--state-ok)]" : value >= 0.85 ? "text-[var(--state-warn)]" : "text-[var(--state-danger)]"
  return (
    <div className="rounded-lg border border-[var(--widget-border)] bg-[var(--widget-surface-alt)] px-3 py-2 text-center">
      <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--widget-muted)]">{label}</p>
      <p className={`text-lg font-bold ${color}`}>{value.toFixed(2)}</p>
    </div>
  )
}

export const EfficiencyGauge = ({ data }: EfficiencyGaugeProps) => {
  const palette = useDashboardTheme()
  const thresholds = useMemo(() => [
    { min: 0, max: 0.85, color: palette.chartDanger },
    { min: 0.85, max: 0.92, color: palette.chartWarn },
    { min: 0.92, max: 1, color: palette.chartOk },
  ], [palette])

  return (
    <div className="h-full rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-surface)] p-4 flex flex-col items-center justify-between gap-4">
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--widget-muted)] self-start">Factor de Potencia Total</p>

      <GaugeMeter
        value={data.fpt}
        min={0.5}
        max={1}
        thresholds={thresholds}
        unit="FPT"
        size={160}
      />

      <div className="grid grid-cols-3 gap-2 w-full">
        <MiniFPCard label="Fase A" value={data.fpa} />
        <MiniFPCard label="Fase B" value={data.fpb} />
        <MiniFPCard label="Fase C" value={data.fpc} />
      </div>
    </div>
  )
}
