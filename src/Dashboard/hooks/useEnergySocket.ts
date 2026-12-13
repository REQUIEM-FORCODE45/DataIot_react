import { useCallback, useEffect, useRef, useState } from "react"
import { useSensorSocket, type SensorRealtimePayload } from "@/hooks/useSensorSocket"
import type { SensorHistoryRecord } from "@/types/sensor"
import { getColombiaTimestamp, toColombiaWall } from "./useColombiaTimestamp"
import { extractRecordTimestamp, parseNumericField, useSensorBootstrap } from "./useSensorBootstrap"

export interface EnergyPoint {
  time: string
  frequency: number
}

export interface VoltagePoint {
  time: string
  va: number
  vb: number
  vc: number
}

export interface EnergyData {
  st: number
  pt: number
  qt: number
  fpt: number
  fpa: number
  fpb: number
  fpc: number
  ia: number
  ib: number
  ic: number
  va: number
  vb: number
  vc: number
  frequency: number
}

const initialState: EnergyData = {
  st: 0, pt: 0, qt: 0,
  fpt: 1, fpa: 1, fpb: 1, fpc: 1,
  ia: 0, ib: 0, ic: 0,
  va: 0, vb: 0, vc: 0,
  frequency: 60,
}

const MAX_POINTS = 200

const parseNumeric = (val: unknown, fallback: number): number =>
  parseNumericField(val) ?? fallback

const parseEnergyPayload = (p: Record<string, unknown>): Partial<EnergyData> => ({
  st: parseNumeric(p.ST, 0),
  pt: parseNumeric(p.PT, 0),
  qt: parseNumeric(p.QT, 0),
  fpt: parseNumeric(p.FPT, 1),
  fpa: parseNumeric(p.FPA, 1),
  fpb: parseNumeric(p.FPB, 1),
  fpc: parseNumeric(p.FPC, 1),
  ia: parseNumeric(p.IA, 0),
  ib: parseNumeric(p.IB, 0),
  ic: parseNumeric(p.IC, 0),
  va: parseNumeric(p.VA, 0),
  vb: parseNumeric(p.VB, 0),
  vc: parseNumeric(p.VC, 0),
  frequency: parseNumeric(p.Fre, 60),
})

const hasEnergyKeys = (p: Record<string, unknown>): boolean =>
  ["ST", "PT", "QT", "FPT", "IA", "IB", "IC", "VA", "VB", "VC", "Fre"].some((k) => p[k] !== undefined)

interface ScopedEnergyState {
  ownerId: string | null
  data: EnergyData
  frequencyHistory: EnergyPoint[]
  voltageHistory: VoltagePoint[]
  lastUpdate: string | null
}

export const useEnergySocket = (sensorId: string | null) => {
  const [scoped, setScoped] = useState<ScopedEnergyState>(() => ({
    ownerId: sensorId,
    data: initialState,
    frequencyHistory: [],
    voltageHistory: [],
    lastUpdate: null,
  }))

  const sensorIdRef = useRef(sensorId)
  const freqRef = useRef<{ ownerId: string | null; pts: EnergyPoint[] }>({ ownerId: sensorId, pts: [] })
  const voltRef = useRef<{ ownerId: string | null; pts: VoltagePoint[] }>({ ownerId: sensorId, pts: [] })
  const liveSeenRef = useRef<{ ownerId: string | null; seen: boolean }>({ ownerId: sensorId, seen: false })

  useEffect(() => {
    sensorIdRef.current = sensorId
    freqRef.current = { ownerId: sensorId, pts: [] }
    voltRef.current = { ownerId: sensorId, pts: [] }
    liveSeenRef.current = { ownerId: sensorId, seen: false }
  }, [sensorId])

  const sensorIds = sensorId ? [sensorId] : []

  const handleBootstrap = useCallback((records: SensorHistoryRecord[]) => {
    const targetId = sensorIdRef.current
    const valid = records
      .map((rec) => rec as Record<string, unknown>)
      .filter(hasEnergyKeys)
    if (valid.length === 0) return

    const freqPts: EnergyPoint[] = []
    const voltPts: VoltagePoint[] = []
    let latestParsed: Partial<EnergyData> | null = null
    let latestTs: string | null = null

    valid.forEach((p) => {
      const ts = extractRecordTimestamp(p)
      const parsed = parseEnergyPayload(p)
      latestParsed = parsed
      latestTs = ts
      if (parsed.frequency && parsed.frequency > 0) {
        freqPts.push({ time: ts, frequency: parsed.frequency })
      }
      if (typeof parsed.va === "number" && typeof parsed.vb === "number" && typeof parsed.vc === "number") {
        voltPts.push({ time: ts, va: parsed.va, vb: parsed.vb, vc: parsed.vc })
      }
    })

    const curFreq = freqRef.current.ownerId === targetId ? freqRef.current.pts : []
    const liveFreqTail = curFreq.filter((lf) => !freqPts.some((hf) => hf.time === lf.time))
    const mergedFreq = [...freqPts, ...liveFreqTail].slice(-MAX_POINTS)
    freqRef.current = { ownerId: targetId, pts: mergedFreq }

    const curVolt = voltRef.current.ownerId === targetId ? voltRef.current.pts : []
    const liveVoltTail = curVolt.filter((lv) => !voltPts.some((hv) => hv.time === lv.time))
    const mergedVolt = [...voltPts, ...liveVoltTail].slice(-MAX_POINTS)
    voltRef.current = { ownerId: targetId, pts: mergedVolt }

    const hasLive = liveSeenRef.current.ownerId === targetId && liveSeenRef.current.seen
    setScoped((prev) => {
      const baseData = prev.ownerId === targetId ? prev.data : initialState
      const baseUpdate = prev.ownerId === targetId ? prev.lastUpdate : null
      return {
        ownerId: targetId,
        frequencyHistory: mergedFreq,
        voltageHistory: mergedVolt,
        data: !hasLive && latestParsed ? { ...baseData, ...latestParsed } : baseData,
        lastUpdate: !hasLive && latestTs ? latestTs : baseUpdate,
      }
    })
  }, [])

  useSensorBootstrap(sensorId, handleBootstrap)

  const handleUpdate = useCallback((payload: SensorRealtimePayload) => {
    if (payload.type_sensor !== "energy") return
    const targetId = sensorIdRef.current
    if (payload.id_sensor !== targetId) return
    const p = payload.payload as Record<string, unknown> | undefined
    if (!p) return

    const timestamp =
      typeof payload.timestamp === "string" && payload.timestamp.length > 10
        ? toColombiaWall(payload.timestamp)
        : extractRecordTimestamp(p) || getColombiaTimestamp()
    const parsed = parseEnergyPayload(p)

    liveSeenRef.current = { ownerId: targetId, seen: true }

    const prevFreq = freqRef.current.ownerId === targetId ? freqRef.current.pts : []
    const nextFreq = parsed.frequency && parsed.frequency > 0
      ? [...prevFreq, { time: timestamp, frequency: parsed.frequency }].slice(-MAX_POINTS)
      : prevFreq
    freqRef.current = { ownerId: targetId, pts: nextFreq }

    const prevVolt = voltRef.current.ownerId === targetId ? voltRef.current.pts : []
    const nextVolt =
      typeof parsed.va === "number" && typeof parsed.vb === "number" && typeof parsed.vc === "number"
        ? [...prevVolt, { time: timestamp, va: parsed.va, vb: parsed.vb, vc: parsed.vc }].slice(-MAX_POINTS)
        : prevVolt
    voltRef.current = { ownerId: targetId, pts: nextVolt }

    setScoped((prev) => {
      const baseData = prev.ownerId === targetId ? prev.data : initialState
      return {
        ownerId: targetId,
        data: { ...baseData, ...parsed },
        frequencyHistory: nextFreq,
        voltageHistory: nextVolt,
        lastUpdate: timestamp,
      }
    })
  }, [])

  const { isConnected } = useSensorSocket({ sensorIds, onSensorUpdate: handleUpdate })

  const active = scoped.ownerId === sensorId
  return {
    ...(active ? scoped.data : initialState),
    frequencyHistory: active ? scoped.frequencyHistory : [],
    voltageHistory: active ? scoped.voltageHistory : [],
    isConnected,
    lastUpdate: active ? scoped.lastUpdate : null,
  }
}
