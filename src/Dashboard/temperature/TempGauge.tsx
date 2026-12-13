import { useMemo } from "react"
import { GaugeMeter } from "../components/GaugeMeter"
import { useDashboardTheme } from "../contexts/DashboardThemeContext"
import type { DashboardThemePalette } from "@/types/shared-appearance"

interface TempGaugeProps {
  value: number
  min?: number
  max?: number
  low?: number
  high?: number
  timestamp?: string | null
}

const getColorThresholds = (min: number, low: number, high: number, max: number, palette: DashboardThemePalette) => {
  const l = Math.max(min, Math.min(low, max))
  const h = Math.max(min, Math.min(high, max))
  if (l >= h) return [
    { min, max: l, color: palette.chartInfo },
    { min: l, max, color: palette.chartDanger },
  ]
  return [
    { min, max: l, color: palette.chartInfo },
    { min: l, max: h, color: palette.chartOk },
    { min: h, max, color: palette.chartDanger },
  ]
}

const getDisplayTicks = (min: number, max: number) => {
  const range = max - min || 1
  return [min, +(min + range * 0.2).toFixed(1), +(min + range * 0.4).toFixed(1), +(min + range * 0.6).toFixed(1)]
}

export const TempGauge = ({ value, min = 0, max = 100, low = 2, high = 6, timestamp }: TempGaugeProps) => {
  const palette = useDashboardTheme()
  const thresholds = useMemo(() => getColorThresholds(min, low, high, max, palette), [min, low, high, max, palette])
  const ticks = useMemo(() => getDisplayTicks(min, max), [min, max])
  return (
    <div className="h-full rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-surface)] p-4 flex items-center justify-center">
      <GaugeMeter
        value={value}
        min={min}
        max={max}
        thresholds={thresholds}
        ticks={ticks}
        label="Temperatura Tanque"
        unit="°C"
        size={200}
        timestamp={timestamp}
      />
    </div>
  )
}
