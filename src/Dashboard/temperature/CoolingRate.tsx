import { TrendingDown, TrendingUp, Minus } from "lucide-react"

interface CoolingRateProps {
  rate: number
  status: "stable" | "cooling" | "heating"
}

export const CoolingRate = ({ rate, status }: CoolingRateProps) => {
  const isCooling = status === "cooling"
  const isHeating = status === "heating"
  const color = isCooling ? "text-[var(--state-ok)]" : isHeating ? "text-[var(--state-danger)]" : "text-[var(--widget-muted)]"

  const Icon = isCooling ? TrendingDown : isHeating ? TrendingUp : Minus

  return (
    <div className="h-full rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-surface)] p-4 flex flex-col justify-center gap-2">
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--widget-muted)]">Tasa de Enfriamiento</p>
      <div className="flex items-center gap-3">
        <Icon className={color} size={28} strokeWidth={2.5} />
        <div>
          <p className={`text-2xl font-bold ${color}`}>
            {rate > 0 ? "+" : ""}{Number.isFinite(rate) ? rate : 0} °C/h
          </p>
          <p className="text-[11px] text-[var(--widget-muted)]">
            {isCooling ? "Enfriando correctamente" : isHeating ? "Calentando" : "Estable"}
          </p>
        </div>
      </div>
    </div>
  )
}
