import { useCallback, useEffect, useRef, useState } from "react"
import { useSensorSocket, type SensorRealtimePayload } from "@/hooks/useSensorSocket"
import type { SensorHistoryRecord } from "@/types/sensor"
import { getColombiaTimestamp, toColombiaWall } from "./useColombiaTimestamp"
import { extractRecordTimestamp, parseNumericField, useSensorBootstrap } from "./useSensorBootstrap"

export interface TempPoint {
  time: string
  temp: number
}

export interface TemperatureData {
  currentTemp: number
  coolingRate: number
  excursionTime: number
  isOutOfRange: boolean
  status: "stable" | "cooling" | "heating"
  minTemp: number
  maxTemp: number
  avgTemp: number
}

export interface TempLimitsOpt { low?: number; high?: number }

const initialState: TemperatureData = {
  currentTemp: 4,
  coolingRate: 0,
  excursionTime: 0,
  isOutOfRange: false,
  status: "stable",
  minTemp: 4,
  maxTemp: 4,
  avgTemp: 4,
}

const MAX_POINTS = 200

const extractTemp = (p: Record<string, unknown>): number | null =>
  parseNumericField(p.Temp) ??
  parseNumericField(p.temperatura) ??
  parseNumericField(p.temp) ??
  parseNumericField(p.value2) ??
  parseNumericField(p.value1)

const calcWsRate = (history: TempPoint[]): number => {
  if (history.length < 2) return 0
  const first = history[0]
  const last = history[history.length - 1]
  const diffMs = new Date(last.time).getTime() - new Date(first.time).getTime()
  if (diffMs <= 0) return 0
  const raw = (last.temp - first.temp) / (diffMs / (1000 * 60 * 60))
  return Number.isFinite(raw) ? Number(raw.toFixed(2)) : 0
}

const summarizeTempPoints = (points: TempPoint[], low: number, high: number): TemperatureData => {
  if (points.length === 0) return initialState
  const temps = points.map((pt) => pt.temp)
  const latest = temps[temps.length - 1]
  const minTemp = Math.min(...temps)
  const maxTemp = Math.max(...temps)
  const avgTemp = Number((temps.reduce((acc, v) => acc + v, 0) / temps.length).toFixed(2))
  const rate = calcWsRate(points)
  return {
    currentTemp: latest,
    coolingRate: rate,
    excursionTime: 0,
    isOutOfRange: latest < low || latest > high,
    status: rate < -0.5 ? "cooling" : rate > 0.5 ? "heating" : "stable",
    minTemp,
    maxTemp,
    avgTemp,
  }
}

interface ScopedTempState {
  ownerId: string | null
  data: TemperatureData
  chartHistory: TempPoint[]
  hasLiveOrHistory: boolean
}

export const useTemperatureSocket = (sensorId: string | null, limits?: TempLimitsOpt) => {
  const [scoped, setScoped] = useState<ScopedTempState>(() => ({
    ownerId: sensorId,
    data: initialState,
    chartHistory: [],
    hasLiveOrHistory: false,
  }))
  const excursionIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const historyRef = useRef<{ ownerId: string | null; points: TempPoint[] }>({ ownerId: sensorId, points: [] })
  const sensorIdRef = useRef(sensorId)
  const limitsRef = useRef(limits)

  useEffect(() => {
    limitsRef.current = limits
  }, [limits])

  useEffect(() => {
    sensorIdRef.current = sensorId
    historyRef.current = { ownerId: sensorId, points: [] }
  }, [sensorId])

  const activeData = scoped.ownerId === sensorId ? scoped.data : initialState
  const activeHistory = scoped.ownerId === sensorId ? scoped.chartHistory : []
  const hasData = scoped.ownerId === sensorId && scoped.hasLiveOrHistory
  const low = limits?.low ?? 2
  const high = limits?.high ?? 6
  const isOutOfRange = hasData ? (activeData.currentTemp < low || activeData.currentTemp > high) : false

  const sensorIds = sensorId ? [sensorId] : []

  useEffect(() => {
    if (excursionIntervalRef.current) clearInterval(excursionIntervalRef.current)
    if (isOutOfRange) {
      excursionIntervalRef.current = setInterval(() => {
        setScoped((prev) => {
          if (prev.ownerId !== sensorIdRef.current) return prev
          return {
            ...prev,
            data: { ...prev.data, excursionTime: prev.data.excursionTime + 1 },
          }
        })
      }, 1000)
    }
    return () => {
      if (excursionIntervalRef.current) clearInterval(excursionIntervalRef.current)
    }
  }, [isOutOfRange])

  const handleBootstrap = useCallback((records: SensorHistoryRecord[]) => {
    const targetId = sensorIdRef.current
    const points: TempPoint[] = []
    records.forEach((rec) => {
      const r = rec as Record<string, unknown>
      const temp = extractTemp(r)
      if (temp === null) return
      points.push({ time: extractRecordTimestamp(r), temp })
    })
    if (points.length === 0) return

    const existingPoints = historyRef.current.ownerId === targetId ? historyRef.current.points : []
    const liveTail = existingPoints.filter(
      (lp) => !points.some((hp) => hp.time === lp.time && hp.temp === lp.temp)
    )
    const merged = [...points, ...liveTail].slice(-MAX_POINTS)
    historyRef.current = { ownerId: targetId, points: merged }

    const curLow = limitsRef.current?.low ?? 2
    const curHigh = limitsRef.current?.high ?? 6
    setScoped((prev) => ({
      ownerId: targetId,
      chartHistory: merged,
      hasLiveOrHistory: true,
      data: {
        ...summarizeTempPoints(merged, curLow, curHigh),
        excursionTime: prev.ownerId === targetId ? prev.data.excursionTime : 0,
      },
    }))
  }, [])

  useSensorBootstrap(sensorId, handleBootstrap)

  const handleUpdate = useCallback((payload: SensorRealtimePayload) => {
    const targetId = sensorIdRef.current
    if (payload.id_sensor !== targetId) return
    const p = payload.payload as Record<string, unknown> | undefined
    if (!p) return
    const temp = extractTemp(p)
    if (temp === null) return

    const timestamp =
      typeof payload.timestamp === "string" && payload.timestamp.length > 10
        ? toColombiaWall(payload.timestamp)
        : extractRecordTimestamp(p) || getColombiaTimestamp()
    const point: TempPoint = { time: timestamp, temp }

    const prevPts = historyRef.current.ownerId === targetId ? historyRef.current.points : []
    const next = [...prevPts, point].slice(-MAX_POINTS)
    historyRef.current = { ownerId: targetId, points: next }

    const rate = calcWsRate(next)
    const curLow = limitsRef.current?.low ?? 2
    const curHigh = limitsRef.current?.high ?? 6
    const outOfRange = temp < curLow || temp > curHigh
    const temps = next.map((pt) => pt.temp)

    setScoped((prev) => ({
      ownerId: targetId,
      chartHistory: next,
      hasLiveOrHistory: true,
      data: {
        currentTemp: temp,
        coolingRate: rate,
        excursionTime: prev.ownerId === targetId ? prev.data.excursionTime : 0,
        isOutOfRange: outOfRange,
        status: rate < -0.5 ? "cooling" : rate > 0.5 ? "heating" : "stable",
        minTemp: Math.min(...temps),
        maxTemp: Math.max(...temps),
        avgTemp: Number((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(2)),
      },
    }))
  }, [])

  const { isConnected } = useSensorSocket({ sensorIds, onSensorUpdate: handleUpdate })

  const lastUpdate = activeHistory.length ? activeHistory[activeHistory.length - 1].time : null

  return { ...activeData, isOutOfRange, chartHistory: activeHistory, isConnected, lastUpdate }
}
