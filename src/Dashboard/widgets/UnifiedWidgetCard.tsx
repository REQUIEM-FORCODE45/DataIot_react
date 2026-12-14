import { useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react"
import {
  Thermometer, Zap, Leaf, SlidersHorizontal, Settings2,
  MousePointerClick, Power, Radio, Minus, Plus, ChevronDown, Check,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Slider } from "@/components/ui/slider"
import { WidgetCard } from "../components/WidgetCard"
import {
  useSensorRuntime,
  type ActuatorRuntimeEntry,
  type TempRuntimeEntry,
} from "../contexts/SensorRuntimeContext"
import { useDashboardTheme } from "../contexts/DashboardThemeContext"
import { spanOfKey, type WidgetSpan } from "../hooks/useDashboardLayout"
import { toColombiaWall } from "../hooks/useColombiaTimestamp"
import { TempGauge } from "../temperature/TempGauge"
import { CoolingRate } from "../temperature/CoolingRate"
import { ThermalExcursion } from "../temperature/ThermalExcursion"
import { TempHistoryChart } from "../temperature/TempHistoryChart"
import { EnergyMetricsSummary } from "../energy/EnergyMetricsSummary"
import { PowerSummary } from "../energy/PowerSummary"
import { EfficiencyGauge } from "../energy/EfficiencyGauge"
import { PhaseImbalance } from "../energy/PhaseImbalance"
import { VoltageChart } from "../energy/VoltageChart"
import { FrequencySparkline } from "../energy/FrequencySparkline"
import { EnvMetricsSummary } from "../environment/EnvMetricsSummary"
import { CO2Indicator } from "../environment/CO2Indicator"
import { ComfortMatrix } from "../environment/ComfortMatrix"
import { TempVsCO2Chart } from "../environment/TempVsCO2Chart"
import {
  WIDGET_DEFS_BY_DOMAIN,
  getWidgetLabel,
  type DashboardSensorItem,
  type DomainKey,
} from "./widgetDefs"

const CONTROL_LABELS = {
  pulsador: "Actuador · Pulsador",
  interruptor: "Actuador · Interruptor",
  slider: "Actuador · Slider",
} as const

const DOMAIN_ICON: Record<DomainKey, typeof Thermometer> = {
  temp: Thermometer,
  energy: Zap,
  ambiente: Leaf,
  actuator: SlidersHorizontal,
}

const ActuatorControlBody = ({
  entry,
  sensor,
}: {
  entry: ActuatorRuntimeEntry
  sensor: DashboardSensorItem
}) => {
  const [draggingVal, setDraggingVal] = useState<number | null>(null)
  const [pulseFlash, setPulseFlash] = useState(false)
  const [sliderInputDraft, setSliderInputDraft] = useState<string | null>(null)

  const shownSlider = draggingVal ?? entry.sliderValue
  const inputDisplayValue = sliderInputDraft ?? String(shownSlider)
  const sourceLabel =
    entry.lastSource === "device"
      ? "Confirmado ESP32"
      : entry.lastSource === "shared"
        ? "Enlace compartido"
        : entry.lastSource === "platform"
          ? "Plataforma"
          : null

  const handlePulseClick = async () => {
    setPulseFlash(true)
    window.setTimeout(() => setPulseFlash(false), 350)
    await entry.triggerPulse()
  }

  const handleStepSlider = (delta: number) => {
    const next = Math.min(entry.max, Math.max(entry.min, Number((shownSlider + delta).toFixed(4))))
    setDraggingVal(null)
    setSliderInputDraft(null)
    entry.commitSlider(next)
  }

  const handleCommitTypedSlider = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const raw = (sliderInputDraft ?? String(shownSlider)).trim().replace(",", ".")
    const parsed = Number(raw)
    if (!raw || !Number.isFinite(parsed)) {
      setSliderInputDraft(null)
      return
    }
    const clamped = Math.min(entry.max, Math.max(entry.min, parsed))
    setDraggingVal(null)
    setSliderInputDraft(null)
    entry.commitSlider(clamped)
  }

  return (
    <div className="h-full rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-surface)] p-4 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.25em] text-[var(--widget-muted)]">
            {CONTROL_LABELS[entry.controlType]}
          </p>
          <p className="text-sm font-semibold text-[var(--widget-text)] mt-0.5 truncate">
            {sensor.label || sensor.id}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--widget-surface-alt)] px-2.5 py-1 text-[11px] font-mono text-[var(--widget-muted)] max-w-full truncate">
          <Radio size={12} className="text-[var(--widget-accent)] shrink-0" />
          <span className="truncate">{entry.mqttTopic}</span>
        </span>
      </div>

      {entry.controlType === "pulsador" && (
        <div className="flex flex-col items-center justify-center gap-3 py-2">
          <Button
            type="button"
            onClick={handlePulseClick}
            disabled={entry.sending}
            className={`h-12 px-6 rounded-xl font-semibold transition-all shadow-sm cursor-pointer ${
              pulseFlash ? "scale-95 bg-emerald-600 hover:bg-emerald-600 text-white" : "bg-[var(--widget-accent)] hover:bg-[var(--widget-accent-strong)] text-[var(--widget-on-accent)]"
            }`}
          >
            <MousePointerClick size={18} />
            {entry.sending ? "Enviando pulso…" : "Pulsar"}
          </Button>
          <p className="text-[11px] text-[var(--widget-muted)] text-center">
            {entry.lastPulseAt
              ? `Último pulso: ${toColombiaWall(entry.lastPulseAt).replace("T", " ").slice(0, 19)}`
              : "Pulso momentáneo (sin retención)"}
          </p>
        </div>
      )}

      {entry.controlType === "interruptor" && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--widget-border)] bg-[var(--widget-surface-alt)] px-4 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                entry.switchState ? "bg-[var(--state-ok-soft)] text-[var(--state-ok)]" : "bg-[var(--state-neutral-soft)] text-[var(--state-neutral)]"
              }`}
            >
              <Power size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--widget-muted)]">Estado</p>
              <p className={`text-lg font-bold truncate ${entry.switchState ? "text-[var(--state-ok)]" : "text-[var(--state-neutral)]"}`}>
                {entry.switchState ? "ENCENDIDO" : "APAGADO"}
              </p>
            </div>
          </div>
          <Switch
            checked={entry.switchState}
            disabled={entry.sending}
            onCheckedChange={entry.toggleSwitch}
            aria-label={`Interruptor ${sensor.label || sensor.id}`}
          />
        </div>
      )}

      {entry.controlType === "slider" && (
        <div className="space-y-3 py-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs text-[var(--widget-muted)]">
              Rango: {entry.min}{entry.unit} – {entry.max}{entry.unit}
            </span>
            <form onSubmit={handleCommitTypedSlider} className="flex items-center gap-1.5">
              <input
                type="number"
                inputMode="decimal"
                min={entry.min}
                max={entry.max}
                step={entry.step}
                disabled={entry.sending}
                value={inputDisplayValue}
                onChange={(e) => setSliderInputDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setSliderInputDraft(null)
                    e.currentTarget.blur()
                  }
                }}
                aria-label={`Valor numérico ${sensor.label || sensor.id}`}
                title={`Ingresa un valor entre ${entry.min} y ${entry.max} y presiona Enter`}
                className="w-20 rounded-md border border-[var(--widget-border)] bg-[var(--widget-surface-alt)] px-2 py-1 text-right text-lg font-bold text-[var(--widget-accent)] tabular-nums focus:border-[var(--widget-accent)] focus:outline-none"
              />
              {entry.unit && (
                <span className="text-sm font-medium text-[var(--widget-muted)]">{entry.unit}</span>
              )}
              {sliderInputDraft !== null && (
                <Button
                  type="submit"
                  size="icon-sm"
                  disabled={entry.sending}
                  title="Aplicar valor (Enter)"
                  className="h-7 w-7 bg-[var(--widget-accent)] text-[var(--widget-on-accent)] hover:bg-[var(--widget-accent-strong)]"
                >
                  <Check size={13} />
                </Button>
              )}
            </form>
          </div>

          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={entry.sending || shownSlider <= entry.min}
              onClick={() => handleStepSlider(-entry.step)}
              title={`Disminuir ${entry.step}`}
              className="border-[var(--widget-border)] bg-[var(--widget-surface)] text-[var(--widget-text)] hover:bg-[var(--widget-surface-alt)]"
            >
              <Minus size={14} />
            </Button>
            <Slider
              min={entry.min}
              max={entry.max}
              step={entry.step}
              value={[shownSlider]}
              disabled={entry.sending}
              onValueChange={(vals) => {
                if (typeof vals[0] === "number") {
                  setSliderInputDraft(null)
                  setDraggingVal(vals[0])
                }
              }}
              onValueCommit={(vals) => {
                setDraggingVal(null)
                setSliderInputDraft(null)
                if (typeof vals[0] === "number") entry.commitSlider(vals[0])
              }}
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={entry.sending || shownSlider >= entry.max}
              onClick={() => handleStepSlider(entry.step)}
              title={`Aumentar ${entry.step}`}
              className="border-[var(--widget-border)] bg-[var(--widget-surface)] text-[var(--widget-text)] hover:bg-[var(--widget-surface-alt)]"
            >
              <Plus size={14} />
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--widget-muted)] border-t border-[var(--widget-border-soft)] pt-2">
        <span>{sourceLabel ?? "Listo para operar"}</span>
        {entry.sending && <span className="text-[var(--state-warn)] font-medium">Publicando MQTT…</span>}
      </div>
      {entry.error && (
        <p className="text-xs text-[var(--state-danger)] bg-[var(--state-danger-soft)] border border-[var(--state-danger-border)] rounded-md px-2.5 py-1.5">
          {entry.error}
        </p>
      )}
    </div>
  )
}

interface UnifiedWidgetCardProps {
  itemKey: string
  sensor: DashboardSensorItem
  widgetId: string
  editing: boolean
  columnCount: number
  sizes: Record<string, WidgetSpan>
  cols: Record<string, number | null>
  isDragging: boolean
  onSizeChange: (itemKey: string, span: WidgetSpan) => void
  onSetCol: (itemKey: string, col: number | null) => void
  onStepItem: (itemKey: string, dir: -1 | 1) => void
  onPointerDown: (itemKey: string, e: ReactPointerEvent<HTMLElement>) => void
}

export const UnifiedWidgetCard = ({
  itemKey,
  sensor,
  widgetId,
  editing,
  columnCount,
  sizes,
  cols,
  isDragging,
  onSizeChange,
  onSetCol,
  onStepItem,
  onPointerDown,
}: UnifiedWidgetCardProps) => {
  const entry = useSensorRuntime(sensor.id)
  const title = getWidgetLabel(sensor.domain, widgetId)
  const subtitle = sensor.label && sensor.label !== sensor.id
    ? `${sensor.id} · ${sensor.label}`
    : sensor.id

  const renderBody = () => {
    if (!entry) {
      return (
        <div className="h-full min-h-[120px] flex items-center justify-center text-xs text-[var(--widget-muted)]">
          Inicializando {sensor.id}…
        </div>
      )
    }

    if (entry.domain === "temp") {
      if (widgetId === "gauge") {
        return (
          <TempGauge
            value={entry.currentTemp}
            min={entry.limits.min}
            max={entry.limits.max}
            low={entry.limits.low}
            high={entry.limits.high}
            timestamp={entry.lastUpdate}
          />
        )
      }
      if (widgetId === "cooling") return <CoolingRate rate={entry.coolingRate} status={entry.status} />
      if (widgetId === "excursion") {
        return <ThermalExcursion seconds={entry.excursionTime} isActive={entry.isOutOfRange} thresholdTemp={entry.limits.high} />
      }
      if (widgetId === "history") {
        return <TempHistoryChart history={entry.chartHistory} low={entry.limits.low} high={entry.limits.high} />
      }
    }

    if (entry.domain === "energy") {
      const energyData = {
        st: entry.st,
        pt: entry.pt,
        qt: entry.qt,
        fpt: entry.fpt,
        fpa: entry.fpa,
        fpb: entry.fpb,
        fpc: entry.fpc,
        ia: entry.ia,
        ib: entry.ib,
        ic: entry.ic,
        va: entry.va,
        vb: entry.vb,
        vc: entry.vc,
        frequency: entry.frequency,
      }
      if (widgetId === "summary") return <EnergyMetricsSummary data={energyData} />
      if (widgetId === "powers") return <PowerSummary data={energyData} />
      if (widgetId === "efficiency") return <EfficiencyGauge data={energyData} />
      if (widgetId === "imbalance") return <PhaseImbalance data={energyData} />
      if (widgetId === "voltage") {
        return <VoltageChart history={entry.voltageHistory} currentVa={entry.va} currentVb={entry.vb} currentVc={entry.vc} />
      }
      if (widgetId === "frequency") {
        return <FrequencySparkline history={entry.frequencyHistory} currentFrequency={entry.frequency} />
      }
    }

    if (entry.domain === "ambiente") {
      if (widgetId === "summary") {
        return (
          <EnvMetricsSummary
            minCo2={entry.minCo2}
            avgCo2={entry.avgCo2}
            maxCo2={entry.maxCo2}
            temperature={entry.temperature}
          />
        )
      }
      if (widgetId === "co2") return <CO2Indicator co2={entry.co2} />
      if (widgetId === "comfort") {
        return <ComfortMatrix temperature={entry.temperature} humidity={entry.humidity} comfortLevel={entry.comfortLevel} />
      }
      if (widgetId === "correlation") return <TempVsCO2Chart history={entry.chartHistory} />
    }

    if (entry.domain === "actuator" && widgetId === "control") {
      return <ActuatorControlBody entry={entry} sensor={sensor} />
    }

    return null
  }

  return (
    <WidgetCard
      id={itemKey}
      title={title}
      subtitle={subtitle}
      editing={editing}
      span={spanOfKey(itemKey, sizes)}
      onSizeChange={(span) => onSizeChange(itemKey, span)}
      onPointerDown={(e) => onPointerDown(itemKey, e)}
      onMoveLeft={() => onStepItem(itemKey, -1)}
      onMoveRight={() => onStepItem(itemKey, 1)}
      isDragging={isDragging}
      colStart={cols[itemKey] ?? null}
      canPin={editing && columnCount > 1}
      onSwapLeft={() => onStepItem(itemKey, -1)}
      onSwapRight={() => onStepItem(itemKey, 1)}
      onColAuto={() => onSetCol(itemKey, null)}
    >
      {renderBody()}
    </WidgetCard>
  )
}

interface SensorControlPanelProps {
  sensors: DashboardSensorItem[]
  widgetConfig: Map<string, Set<string>>
  readOnly?: boolean
  onToggleWidget: (sensorId: string, widgetId: string) => void
  onRestoreSensor: (sensorId: string, domain: DomainKey) => void
}

const TempLimitsEditor = ({ entry }: { entry: TempRuntimeEntry }) => (
  <div className="mt-2 rounded-lg border border-[var(--widget-border)] bg-[var(--widget-surface-alt)] p-3 space-y-2">
    <div className="flex items-center justify-between">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--widget-muted)]">
        Límites — {entry.sensor.id}
      </p>
      <button type="button" onClick={entry.resetLimits} className="text-[11px] text-[var(--widget-accent)] hover:underline">
        Restablecer
      </button>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <label className="flex flex-col gap-0.5">
        <span className="text-[10px] text-[var(--widget-muted)]">Mín Gauge</span>
        <input
          type="number"
          value={entry.limits.min}
          onChange={(e) => entry.setLimits({ min: Number(e.target.value) })}
          className="rounded border border-[var(--widget-border)] bg-[var(--widget-surface)] px-2 py-1 text-xs text-center text-[var(--widget-text)]"
        />
      </label>
      <label className="flex flex-col gap-0.5">
        <span className="text-[10px] text-[var(--widget-muted)]">Máx Gauge</span>
        <input
          type="number"
          value={entry.limits.max}
          onChange={(e) => entry.setLimits({ max: Number(e.target.value) })}
          className="rounded border border-[var(--widget-border)] bg-[var(--widget-surface)] px-2 py-1 text-xs text-center text-[var(--widget-text)]"
        />
      </label>
      <label className="flex flex-col gap-0.5">
        <span className="text-[10px] text-[var(--state-ok)]">Límite bajo</span>
        <input
          type="number"
          step="0.1"
          value={entry.limits.low}
          onChange={(e) => entry.setLimits({ low: Number(e.target.value) })}
          className="rounded border border-[var(--widget-border)] bg-[var(--widget-surface)] px-2 py-1 text-xs text-center text-[var(--widget-text)]"
        />
      </label>
      <label className="flex flex-col gap-0.5">
        <span className="text-[10px] text-[var(--state-danger)]">Límite alto</span>
        <input
          type="number"
          step="0.1"
          value={entry.limits.high}
          onChange={(e) => entry.setLimits({ high: Number(e.target.value) })}
          className="rounded border border-[var(--widget-border)] bg-[var(--widget-surface)] px-2 py-1 text-xs text-center text-[var(--widget-text)]"
        />
      </label>
    </div>
  </div>
)

const SensorRowItem = ({
  sensor,
  enabledWidgets,
  readOnly,
  onToggleWidget,
  onRestoreSensor,
}: {
  sensor: DashboardSensorItem
  enabledWidgets: Set<string>
  readOnly: boolean
  onToggleWidget: (sensorId: string, widgetId: string) => void
  onRestoreSensor: (sensorId: string, domain: DomainKey) => void
}) => {
  const palette = useDashboardTheme()
  const entry = useSensorRuntime(sensor.id)
  const [showLimits, setShowLimits] = useState(false)
  const Icon = DOMAIN_ICON[sensor.domain] ?? Leaf
  const domainColor: Record<DomainKey, string> = {
    temp: palette.domainTemp,
    energy: palette.domainEnergy,
    ambiente: palette.domainEnvironment,
    actuator: palette.domainActuator,
  }
  const iconColor = domainColor[sensor.domain] ?? palette.domainTemp
  const defs = WIDGET_DEFS_BY_DOMAIN[sensor.domain] ?? []
  const isConnected = entry?.isConnected ?? false

  return (
    <div
      style={{ colorScheme: palette.isDark ? "dark" : "light" }}
      className="rounded-[10px] border border-[var(--widget-border)] bg-[var(--widget-surface)] px-3 py-2.5 space-y-2"
    >
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <Icon size={15} className="shrink-0" style={{ color: iconColor }} />
          <span className="text-xs font-semibold text-[var(--widget-text)]">{sensor.id}</span>
          {sensor.label && sensor.label !== sensor.id && (
            <span className="text-xs text-[var(--widget-muted)] truncate">· {sensor.label}</span>
          )}
          {sensor.areaName && (
            <span className="text-[11px] text-[var(--widget-subtle)] truncate">({sensor.areaName})</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              isConnected ? "bg-[var(--state-ok-soft)] text-[var(--state-ok)]" : "bg-[var(--state-warn-soft)] text-[var(--state-warn)]"
            }`}
          >
            {isConnected ? "En vivo" : "Sin conexión"}
          </span>
          {!readOnly && sensor.domain === "temp" && entry?.domain === "temp" && (
            <button
              type="button"
              onClick={() => setShowLimits((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${
                showLimits
                  ? "bg-[var(--widget-accent)] text-[var(--widget-on-accent)] border-[var(--widget-accent)]"
                  : "bg-[var(--widget-surface)] border-[var(--widget-border)] text-[var(--widget-text)] hover:bg-[var(--widget-surface-alt)]"
              }`}
            >
              <Settings2 size={11} />
              Límites
            </button>
          )}
        </div>
      </div>

      {!readOnly && defs.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {defs.map((w) => {
            const active = enabledWidgets.has(w.id)
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => onToggleWidget(sensor.id, w.id)}
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--widget-accent-strong)] text-[var(--widget-on-accent)]"
                    : "bg-[var(--widget-surface-alt)] text-[var(--widget-muted)] border border-[var(--widget-border)] hover:bg-[var(--widget-accent-soft)]"
                }`}
              >
                {w.label}
              </button>
            )
          })}
          {enabledWidgets.size === 0 && (
            <button
              type="button"
              onClick={() => onRestoreSensor(sensor.id, sensor.domain)}
              className="text-[11px] font-semibold text-[var(--widget-accent)] hover:underline ml-1"
            >
              Restaurar
            </button>
          )}
        </div>
      )}

      {showLimits && entry?.domain === "temp" && <TempLimitsEditor entry={entry} />}
    </div>
  )
}

export const SensorControlBar = ({
  sensors,
  widgetConfig,
  readOnly = false,
  onToggleWidget,
  onRestoreSensor,
}: SensorControlPanelProps) => {
  const [expanded, setExpanded] = useState(true)

  return (
    <div className="rounded-[12px] border border-[var(--widget-border)] bg-[var(--widget-panel)] px-4 py-3 shadow-sm space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] uppercase tracking-[0.25em] text-[var(--widget-muted)] font-medium">
            Sensores y widgets ({sensors.length})
          </span>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--widget-accent)] hover:underline"
          >
            {expanded ? "Ocultar selección" : "Mostrar selección"}
            <ChevronDown size={14} className={expanded ? "rotate-180 transition-transform" : "transition-transform"} />
          </button>
        )}
      </div>

      {(expanded || readOnly) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {sensors.map((s) => (
            <SensorRowItem
              key={s.id}
              sensor={s}
              enabledWidgets={widgetConfig.get(s.id) ?? new Set()}
              readOnly={readOnly}
              onToggleWidget={onToggleWidget}
              onRestoreSensor={onRestoreSensor}
            />
          ))}
        </div>
      )}
    </div>
  )
}
