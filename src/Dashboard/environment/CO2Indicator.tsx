import { Wind } from "lucide-react"

interface CO2IndicatorProps {
  co2: number
}

const getLevel = (co2: number) => {
  if (co2 < 800) return { label: "Excelente", color: "text-[var(--state-ok)]", bg: "bg-[var(--state-ok-soft)]", border: "border-[var(--state-ok-border)]", accent: "var(--state-ok)" }
  if (co2 < 1000) return { label: "Moderado", color: "text-[var(--state-warn)]", bg: "bg-[var(--state-warn-soft)]", border: "border-[var(--state-warn-border)]", accent: "var(--state-warn)" }
  return { label: "Requiere ventilación", color: "text-[var(--state-danger)]", bg: "bg-[var(--state-danger-soft)]", border: "border-[var(--state-danger-border)]", accent: "var(--state-danger)" }
}

export const CO2Indicator = ({ co2 }: CO2IndicatorProps) => {
  const level = getLevel(co2)

  return (
    <div className={`h-full rounded-[12px] border ${level.border} ${level.bg} p-4 flex flex-col justify-center gap-2`} style={{ borderTopColor: level.accent, borderTopWidth: 2 }}>
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-[0.3em] text-[var(--widget-muted)]">CO₂</p>
        <Wind size={18} className="text-[var(--widget-muted)]" />
      </div>
      <p className="text-3xl font-bold text-[var(--widget-text)]">{co2} <span className="text-sm font-normal text-[var(--widget-muted)]">ppm</span></p>
      <span className={`inline-flex self-start rounded-full px-2 py-0.5 text-[11px] font-semibold ${level.color} ${level.bg}`}>
        {level.label}
      </span>
    </div>
  )
}
