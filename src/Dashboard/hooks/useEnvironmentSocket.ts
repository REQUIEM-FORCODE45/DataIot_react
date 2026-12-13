import { useCallback, useEffect, useRef, useState } from "react"
import { useSensorSocket, type SensorRealtimePayload } from "@/hooks/useSensorSocket"
import type { SensorHistoryRecord } from "@/types/sensor"
import { getColombiaTimestamp, toColombiaWall } from "./useColombiaTimestamp"
import { extractRecordTimestamp, parseNumericField, useSensorBootstrap } from "./useSensorBootstrap"

export interface EnvPoint {
  time: string
  temp: number
  co2: number
  humidity: number
}

export interface EnvironmentData {
  co2: number
  temperature: number
  humidity: number
  comfortLevel: "ideal" | "stuffiness" | "dry" | "hot" | "cold"
  minCo2: number
  maxCo2: number
  avgCo2: number
}

const initialState: EnvironmentData = {
  co2: 600,
  temperature: 24,
  humidity: 50,
  comfortLevel: "ideal",
  minCo2: 600,
  maxCo2: 600,
  avgCo2: 600,
}

const MAX_POINTS = 200

const calcComfort = (temp: number, hum: number): EnvironmentData["comfortLevel"] => {
  if (temp >= 22 && temp <= 26 && hum >= 40 && hum <= 60) return "ideal"
  if (temp > 26 && hum > 60) return "stuffiness"
  if (hum < 40) return "dry"
  if (temp > 28) return "hot"
  if (temp < 18) return "cold"
  return "ideal"
}

const extractEnvFields = (p: Record<string, unknown>) => ({
  co2: parseNumericField(p.value1) ?? parseNumericField(p.co2),
  temp: parseNumericField(p.value2) ?? parseNumericField(p.temp),
  humidity: parseNumericField(p.value4) ?? parseNumericField(p.humidity),
})

const summarizeEnv = (points: EnvPoint[]): EnvironmentData => {
  if (points.length === 0) return initialState
  const latest = points[points.length - 1]
  const co2Vals = points.map((pt) => pt.co2).filter((v) => Number.isFinite(v))
  const minCo2 = co2Vals.length ? Math.min(...co2Vals) : latest.co2
  const maxCo2 = co2Vals.length ? Math.max(...co2Vals) : latest.co2
  const avgCo2 = co2Vals.length ? Math.round(co2Vals.reduce((a, b) => a + b, 0) / co2Vals.length) : latest.co2
  return {
    co2: latest.co2,
    temperature: latest.temp,
    humidity: latest.humidity,
    comfortLevel: calcComfort(latest.temp, latest.humidity),
    minCo2,
    maxCo2,
    avgCo2,
  }
}

interface ScopedEnvState {
  ownerId: string | null
  data: EnvironmentData
  chartHistory: EnvPoint[]
}

export const useEnvironmentSocket = (sensorId: string | null) => {
  const [scoped, setScoped] = useState<ScopedEnvState>(() => ({
    ownerId: sensorId,
    data: initialState,
    chartHistory: [],
  }))

  const sensorIdRef = useRef(sensorId)
  const historyRef = useRef<{ ownerId: string | null; pts: EnvPoint[] }>({ ownerId: sensorId, pts: [] })
  const latestRef = useRef<{ ownerId: string | null; data: EnvironmentData }>({ ownerId: sensorId, data: initialState })

  useEffect(() => {
    sensorIdRef.current = sensorId
    historyRef.current = { ownerId: sensorId, pts: [] }
    latestRef.current = { ownerId: sensorId, data: initialState }
  }, [sensorId])

  const sensorIds = sensorId ? [sensorId] : []

  const handleBootstrap = useCallback((records: SensorHistoryRecord[]) => {
    const targetId = sensorIdRef.current
    const points: EnvPoint[] = []
    let lastCo2 = initialState.co2
    let lastTemp = initialState.temperature
    let lastHum = initialState.humidity

    records.forEach((rec) => {
      const r = rec as Record<string, unknown>
      const { co2, temp, humidity } = extractEnvFields(r)
      if (co2 === null && temp === null && humidity === null) return
      if (co2 !== null) lastCo2 = co2
      if (temp !== null) lastTemp = temp
      if (humidity !== null) lastHum = humidity
      points.push({
        time: extractRecordTimestamp(r),
        co2: lastCo2,
        temp: lastTemp,
        humidity: lastHum,
      })
    })
    if (points.length === 0) return

    const curPts = historyRef.current.ownerId === targetId ? historyRef.current.pts : []
    const liveTail = curPts.filter(
      (lp) => !points.some((hp) => hp.time === lp.time && hp.co2 === lp.co2 && hp.temp === lp.temp)
    )
    const merged = [...points, ...liveTail].slice(-MAX_POINTS)
    historyRef.current = { ownerId: targetId, pts: merged }
    const summary = summarizeEnv(merged)
    latestRef.current = { ownerId: targetId, data: summary }
    setScoped({ ownerId: targetId, data: summary, chartHistory: merged })
  }, [])

  useSensorBootstrap(sensorId, handleBootstrap)

  const handleUpdate = useCallback((payload: SensorRealtimePayload) => {
    if (payload.type_sensor !== "ambiente") return
    const targetId = sensorIdRef.current
    if (payload.id_sensor !== targetId) return
    const p = payload.payload as Record<string, unknown> | undefined
    if (!p) return

    const { co2, temp, humidity } = extractEnvFields(p)
    if (co2 === null && temp === null && humidity === null) return

    const timestamp =
      typeof payload.timestamp === "string" && payload.timestamp.length > 10
        ? toColombiaWall(payload.timestamp)
        : extractRecordTimestamp(p) || getColombiaTimestamp()

    const prev = latestRef.current.ownerId === targetId ? latestRef.current.data : initialState
    const point: EnvPoint = {
      time: timestamp,
      co2: co2 ?? prev.co2,
      temp: temp ?? prev.temperature,
      humidity: humidity ?? prev.humidity,
    }

    const curPts = historyRef.current.ownerId === targetId ? historyRef.current.pts : []
    const next = [...curPts, point].slice(-MAX_POINTS)
    historyRef.current = { ownerId: targetId, pts: next }
    const summary = summarizeEnv(next)
    latestRef.current = { ownerId: targetId, data: summary }
    setScoped({ ownerId: targetId, data: summary, chartHistory: next })
  }, [])

  const { isConnected } = useSensorSocket({ sensorIds, onSensorUpdate: handleUpdate })

  const active = scoped.ownerId === sensorId
  return {
    ...(active ? scoped.data : initialState),
    chartHistory: active ? scoped.chartHistory : [],
    isConnected,
  }
}
