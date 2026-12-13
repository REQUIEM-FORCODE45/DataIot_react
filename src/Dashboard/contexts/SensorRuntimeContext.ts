import { createContext, useContext, useSyncExternalStore } from "react"
import type { TempLimits } from "../hooks/usePersistedLimits"
import type { TempPoint } from "../hooks/useTemperatureSocket"
import type { EnergyData, EnergyPoint, VoltagePoint } from "../hooks/useEnergySocket"
import type { EnvPoint, EnvironmentData } from "../hooks/useEnvironmentSocket"
import type { DashboardSensorItem } from "../widgets/widgetDefs"

export interface TempRuntimeEntry {
  domain: "temp"
  sensor: DashboardSensorItem
  currentTemp: number
  coolingRate: number
  excursionTime: number
  isOutOfRange: boolean
  status: "stable" | "cooling" | "heating"
  chartHistory: TempPoint[]
  isConnected: boolean
  lastUpdate: string | null
  limits: TempLimits
  setLimits: (patch: Partial<TempLimits>) => void
  resetLimits: () => void
}

export interface EnergyRuntimeEntry extends EnergyData {
  domain: "energy"
  sensor: DashboardSensorItem
  frequencyHistory: EnergyPoint[]
  voltageHistory: VoltagePoint[]
  isConnected: boolean
  lastUpdate: string | null
}

export interface EnvRuntimeEntry extends EnvironmentData {
  domain: "ambiente"
  sensor: DashboardSensorItem
  chartHistory: EnvPoint[]
  isConnected: boolean
}

export interface ActuatorRuntimeEntry {
  domain: "actuator"
  sensor: DashboardSensorItem
  switchState: boolean
  sliderValue: number
  lastPulseAt: string | null
  lastUpdate: string | null
  lastSource: string | null
  sending: boolean
  error: string | null
  controlType: "pulsador" | "interruptor" | "slider"
  min: number
  max: number
  step: number
  unit: string
  mqttTopic: string
  isConnected: boolean
  triggerPulse: () => Promise<void>
  toggleSwitch: (next: boolean) => Promise<void>
  commitSlider: (next: number) => Promise<void>
}

export type SensorRuntimeEntry =
  | TempRuntimeEntry
  | EnergyRuntimeEntry
  | EnvRuntimeEntry
  | ActuatorRuntimeEntry

export interface SensorRuntimeStore {
  getSnapshot: (sensorId: string) => SensorRuntimeEntry | null
  subscribe: (sensorId: string, listener: () => void) => () => void
  setEntry: (sensorId: string, entry: SensorRuntimeEntry) => void
  removeEntry: (sensorId: string) => void
}

export const createSensorStore = (): SensorRuntimeStore => {
  const entries = new Map<string, SensorRuntimeEntry>()
  const listeners = new Map<string, Set<() => void>>()

  const notify = (sensorId: string) => {
    listeners.get(sensorId)?.forEach((fn) => fn())
  }

  return {
    getSnapshot: (sensorId) => entries.get(sensorId) ?? null,
    subscribe: (sensorId, listener) => {
      let set = listeners.get(sensorId)
      if (!set) {
        set = new Set()
        listeners.set(sensorId, set)
      }
      set.add(listener)
      return () => {
        set?.delete(listener)
        if (set && set.size === 0) listeners.delete(sensorId)
      }
    },
    setEntry: (sensorId, entry) => {
      entries.set(sensorId, entry)
      notify(sensorId)
    },
    removeEntry: (sensorId) => {
      entries.delete(sensorId)
      notify(sensorId)
    },
  }
}

export const SensorRuntimeContext = createContext<SensorRuntimeStore | null>(null)

export const useSensorRuntime = (sensorId: string): SensorRuntimeEntry | null => {
  const store = useContext(SensorRuntimeContext)
  return useSyncExternalStore(
    (listener) => (store ? store.subscribe(sensorId, listener) : () => {}),
    () => (store ? store.getSnapshot(sensorId) : null),
    () => null,
  )
}
