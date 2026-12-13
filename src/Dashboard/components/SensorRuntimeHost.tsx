import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useTemperatureSocket } from "../hooks/useTemperatureSocket"
import { usePersistedLimits } from "../hooks/usePersistedLimits"
import { useEnergySocket } from "../hooks/useEnergySocket"
import { useEnvironmentSocket } from "../hooks/useEnvironmentSocket"
import { useActuatorSocket } from "../hooks/useActuatorSocket"
import type { DashboardSensorItem } from "../widgets/widgetDefs"
import {
  createSensorStore,
  SensorRuntimeContext,
  type ActuatorRuntimeEntry,
  type EnergyRuntimeEntry,
  type EnvRuntimeEntry,
  type SensorRuntimeStore,
  type TempRuntimeEntry,
} from "../contexts/SensorRuntimeContext"

const TempRunner = ({ sensor, store }: { sensor: DashboardSensorItem; store: SensorRuntimeStore }) => {
  const { limits, setLimits, reset } = usePersistedLimits(sensor.id)
  const temp = useTemperatureSocket(sensor.id, { low: limits.low, high: limits.high })

  const entry = useMemo<TempRuntimeEntry>(() => ({
    domain: "temp",
    sensor,
    limits,
    setLimits,
    resetLimits: reset,
    currentTemp: temp.currentTemp,
    coolingRate: temp.coolingRate,
    excursionTime: temp.excursionTime,
    isOutOfRange: temp.isOutOfRange,
    status: temp.status,
    chartHistory: temp.chartHistory,
    isConnected: temp.isConnected,
    lastUpdate: temp.lastUpdate,
  }), [sensor, limits, setLimits, reset, temp])

  useEffect(() => {
    store.setEntry(sensor.id, entry)
  }, [store, sensor.id, entry])

  useEffect(() => () => store.removeEntry(sensor.id), [store, sensor.id])

  return null
}

const EnergyRunner = ({ sensor, store }: { sensor: DashboardSensorItem; store: SensorRuntimeStore }) => {
  const energy = useEnergySocket(sensor.id)

  const entry = useMemo<EnergyRuntimeEntry>(() => ({
    domain: "energy",
    sensor,
    ...energy,
  }), [sensor, energy])

  useEffect(() => {
    store.setEntry(sensor.id, entry)
  }, [store, sensor.id, entry])

  useEffect(() => () => store.removeEntry(sensor.id), [store, sensor.id])

  return null
}

const EnvRunner = ({ sensor, store }: { sensor: DashboardSensorItem; store: SensorRuntimeStore }) => {
  const env = useEnvironmentSocket(sensor.id)

  const entry = useMemo<EnvRuntimeEntry>(() => ({
    domain: "ambiente",
    sensor,
    ...env,
  }), [sensor, env])

  useEffect(() => {
    store.setEntry(sensor.id, entry)
  }, [store, sensor.id, entry])

  useEffect(() => () => store.removeEntry(sensor.id), [store, sensor.id])

  return null
}

const ActuatorRunner = ({ sensor, store }: { sensor: DashboardSensorItem; store: SensorRuntimeStore }) => {
  const act = useActuatorSocket(sensor.id, sensor.actuatorConfig)

  const entry = useMemo<ActuatorRuntimeEntry>(() => ({
    domain: "actuator",
    sensor,
    ...act,
  }), [sensor, act])

  useEffect(() => {
    store.setEntry(sensor.id, entry)
  }, [store, sensor.id, entry])

  useEffect(() => () => store.removeEntry(sensor.id), [store, sensor.id])

  return null
}

export const SensorRuntimeHost = ({
  sensors,
  children,
}: {
  sensors: DashboardSensorItem[]
  children: ReactNode
}) => {
  const [store] = useState<SensorRuntimeStore>(() => createSensorStore())

  return (
    <SensorRuntimeContext.Provider value={store}>
      {sensors.map((s) => {
        if (s.domain === "temp") return <TempRunner key={s.id} sensor={s} store={store} />
        if (s.domain === "energy") return <EnergyRunner key={s.id} sensor={s} store={store} />
        if (s.domain === "actuator") return <ActuatorRunner key={s.id} sensor={s} store={store} />
        return <EnvRunner key={s.id} sensor={s} store={store} />
      })}
      {children}
    </SensorRuntimeContext.Provider>
  )
}
