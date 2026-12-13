import { Thermometer, Droplets } from "lucide-react"
import type { EnvironmentData } from "../hooks/useEnvironmentSocket"

interface ComfortMatrixProps {
  temperature: number
  humidity: number
  comfortLevel: EnvironmentData["comfortLevel"]
}

const COMFORT_LABELS: Record<string, { label: string; color: string; bg: string; description: string }> = {
  ideal: { label: "Confort Ideal", color: "text-[var(--state-ok)]", bg: "bg-[var(--state-ok-soft)]", description: "Temperatura y humedad en rango óptimo" },
  stuffiness: { label: "Bochorno", color: "text-[var(--state-warn)]", bg: "bg-[var(--state-warn-soft)]", description: "Alta temperatura y humedad" },
  dry: { label: "Seco", color: "text-[var(--state-warn)]", bg: "bg-[var(--state-warn-soft)]", description: "Humedad por debajo del 40%" },
  hot: { label: "Caluroso", color: "text-[var(--state-danger)]", bg: "bg-[var(--state-danger-soft)]", description: "Temperatura superior a 28°C" },
  cold: { label: "Frío", color: "text-[var(--state-info)]", bg: "bg-[var(--state-info-soft)]", description: "Temperatura inferior a 18°C" },
}

export const ComfortMatrix = ({ temperature, humidity, comfortLevel }: ComfortMatrixProps) => {
  const info = COMFORT_LABELS[comfortLevel] ?? COMFORT_LABELS.ideal

  return (
    <div className="h-full rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-surface)] p-4 flex flex-col justify-center gap-3">
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--widget-muted)]">Confort Térmico</p>

      <span className={`inline-flex self-start rounded-full px-3 py-1 text-xs font-semibold ${info.color} ${info.bg}`}>
        {info.label}
      </span>

      <p className="text-[11px] text-[var(--widget-muted)]">{info.description}</p>

      <div className="flex gap-4 mt-1">
        <div className="flex items-center gap-2">
          <Thermometer size={16} className="text-[var(--widget-accent)]" />
          <div>
            <p className="text-[11px] text-[var(--widget-muted)]">Temperatura</p>
            <p className="text-sm font-semibold text-[var(--widget-text)]">{temperature.toFixed(1)}°C</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Droplets size={16} className="text-[var(--widget-accent)]" />
          <div>
            <p className="text-[11px] text-[var(--widget-muted)]">Humedad</p>
            <p className="text-sm font-semibold text-[var(--widget-text)]">{humidity.toFixed(0)}%</p>
          </div>
        </div>
      </div>
    </div>
  )
}
