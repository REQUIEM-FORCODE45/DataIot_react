import { useState } from "react"
import { Thermometer, Settings2 } from "lucide-react"
import { SectionHeader } from "../components/SectionHeader"
import { useTemperatureSocket } from "../hooks/useTemperatureSocket"
import { usePersistedLimits } from "../hooks/usePersistedLimits"
import { TempGauge } from "./TempGauge"
import { ThermalExcursion } from "./ThermalExcursion"
import { CoolingRate } from "./CoolingRate"
import { TempHistoryChart } from "./TempHistoryChart"
import type { SensorOption } from "../DashboardLayout"

interface TemperatureDashboardProps {
  sensorId: string | null
  sensorOptions: SensorOption[]
  onSelectSensor: (id: string) => void
}

export const TemperatureDashboard = ({ sensorId, sensorOptions, onSelectSensor }: TemperatureDashboardProps) => {
  const { limits, setLimits, reset } = usePersistedLimits(sensorId)
  const { currentTemp, coolingRate, excursionTime, isOutOfRange, status, chartHistory, isConnected, lastUpdate } =
    useTemperatureSocket(sensorId, { low: limits.low, high: limits.high })
  const [showLimits, setShowLimits] = useState(false)

  if (!sensorId) {
    return (
      <div className="space-y-6">
        <SectionHeader title="Temperatura" subtitle="Tanque de Leche — Cadena de Frío" icon={<Thermometer size={22} />} />
        <div className="rounded-[12px] border border-dashed border-black/10 bg-white p-8 text-center text-[#64748b]">
          No hay sensores de temperatura disponibles para tu entidad.
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Temperatura"
        subtitle="Tanque de Leche — Cadena de Frío"
        icon={<Thermometer size={22} />}
        rightContent={
          <div className="flex items-center gap-3">
            {sensorOptions.length > 1 && (
              <select
                value={sensorId}
                onChange={(e) => onSelectSensor(e.target.value)}
                className="rounded-lg border border-black/10 bg-white px-3 py-1.5 text-sm text-[#1e293b] focus:outline-none focus:ring-2 focus:ring-[#00554f]/20"
              >
                {sensorOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.id}</option>
                ))}
              </select>
            )}
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                isConnected ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
              }`}
            >
              {isConnected ? "En vivo" : "Sin conexión"}
            </span>
            <button type="button" onClick={() => setShowLimits((v) => !v)} className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${showLimits ? "bg-[#00554f] text-white border-[#00554f]" : "bg-white border-black/10 text-[#1e293b]"}`}>
              <Settings2 size={12} /> Límites
            </button>
          </div>
        }
      />

      {showLimits && (
        <div className="rounded-[12px] border border-black/10 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.3em] text-[#64748b]">Configurar límites — {sensorId}</p>
            <button type="button" onClick={reset} className="text-[11px] text-[#00554f] hover:underline">Restablecer</button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.1em] text-[#64748b]">Mín Gauge</span>
              <input type="number" value={limits.min} onChange={(e) => setLimits({ min: Number(e.target.value) })} className="rounded-md border border-black/10 px-2 py-1 text-sm text-center" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.1em] text-[#64748b]">Máx Gauge</span>
              <input type="number" value={limits.max} onChange={(e) => setLimits({ max: Number(e.target.value) })} className="rounded-md border border-black/10 px-2 py-1 text-sm text-center" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.1em] text-[#22c55e]">Límite bajo</span>
              <input type="number" step="0.1" value={limits.low} onChange={(e) => setLimits({ low: Number(e.target.value) })} className="rounded-md border border-black/10 px-2 py-1 text-sm text-center" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.1em] text-[#ef4444]">Límite alto</span>
              <input type="number" step="0.1" value={limits.high} onChange={(e) => setLimits({ high: Number(e.target.value) })} className="rounded-md border border-black/10 px-2 py-1 text-sm text-center" />
            </label>
          </div>
          <p className="text-[11px] text-[#94a3b8]">Persistencia por sensor · Gauge {limits.min}–{limits.max}°C · Óptimo {limits.low}–{limits.high}°C</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <TempGauge value={currentTemp} min={limits.min} max={limits.max} low={limits.low} high={limits.high} timestamp={lastUpdate} />
        <ThermalExcursion seconds={excursionTime} isActive={isOutOfRange} thresholdTemp={limits.high} />
        <CoolingRate rate={coolingRate} status={status} />
      </div>

      <TempHistoryChart history={chartHistory} low={limits.low} high={limits.high} />
    </div>
  )
}
