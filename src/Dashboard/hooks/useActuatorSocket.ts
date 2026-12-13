import { useCallback, useEffect, useRef, useState } from "react"
import axios from "axios"
import { useSharedSocket } from "@/Dashboard/contexts/SensorSocketContext"
import { useSensorSocket, type SensorRealtimePayload } from "@/hooks/useSensorSocket"
import { apiCommands } from "@/api/Commands"
import { apiShared } from "@/api/shared"
import type { ActuatorConfig } from "@/types/entidad"
import type { SensorHistoryRecord } from "@/types/sensor"
import { getColombiaTimestamp, toColombiaWall } from "./useColombiaTimestamp"
import { extractRecordTimestamp, parseNumericField, useSensorBootstrap } from "./useSensorBootstrap"

export interface ActuatorState {
  ownerId: string | null
  switchState: boolean
  sliderValue: number
  lastPulseAt: string | null
  lastUpdate: string | null
  lastSource: string | null
  sending: boolean
  error: string | null
}

const parseBool = (v: unknown): boolean | null => {
  if (typeof v === "boolean") return v
  if (v === 1 || v === "1" || v === "true" || v === "ON" || v === "on") return true
  if (v === 0 || v === "0" || v === "false" || v === "OFF" || v === "off") return false
  return null
}

const clampVal = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v))

const emptyState = (ownerId: string | null, min: number): ActuatorState => ({
  ownerId,
  switchState: false,
  sliderValue: min,
  lastPulseAt: null,
  lastUpdate: null,
  lastSource: null,
  sending: false,
  error: null,
})

export const useActuatorSocket = (sensorId: string | null, config?: ActuatorConfig) => {
  const min = Number.isFinite(config?.min) ? Number(config!.min) : 0
  const max = Number.isFinite(config?.max) && Number(config!.max) > min ? Number(config!.max) : min + 100
  const controlType = config?.control_type ?? "interruptor"

  const [state, setState] = useState<ActuatorState>(() => emptyState(sensorId, min))

  const sharedCtx = useSharedSocket()
  const shareAuth = sharedCtx?.shareAuth
  const sensorIdRef = useRef(sensorId)
  const boundsRef = useRef({ min, max })

  useEffect(() => {
    sensorIdRef.current = sensorId
    boundsRef.current = { min, max }
  }, [sensorId, min, max])

  const applyRecord = useCallback((targetId: string | null, p: Record<string, unknown>, ts: string) => {
    const b = parseBool(p.state)
    const numVal = parseNumericField(p.value)
    const source = typeof p.source === "string" ? p.source : null
    const isPulse = p.type === "pulsador" || p.action === "press"

    setState((prev) => {
      const base = prev.ownerId === targetId ? prev : emptyState(targetId, boundsRef.current.min)
      return {
        ...base,
        ownerId: targetId,
        ...(b !== null ? { switchState: b } : null),
        ...(numVal !== null ? { sliderValue: clampVal(numVal, boundsRef.current.min, boundsRef.current.max) } : null),
        ...(isPulse ? { lastPulseAt: ts } : null),
        lastUpdate: ts,
        lastSource: source ?? base.lastSource,
        error: null,
      }
    })
  }, [])

  const handleBootstrap = useCallback((records: SensorHistoryRecord[]) => {
    if (!records.length) return
    const latest = records[records.length - 1] as Record<string, unknown>
    applyRecord(sensorIdRef.current, latest, extractRecordTimestamp(latest))
  }, [applyRecord])

  useSensorBootstrap(sensorId, handleBootstrap, 5)

  const handleUpdate = useCallback((payload: SensorRealtimePayload) => {
    if (payload.id_sensor !== sensorIdRef.current) return
    const p = payload.payload as Record<string, unknown> | undefined
    if (!p) return
    const ts =
      typeof payload.timestamp === "string" && payload.timestamp.length > 10
        ? toColombiaWall(payload.timestamp)
        : extractRecordTimestamp(p) || getColombiaTimestamp()
    applyRecord(sensorIdRef.current, p, ts)
  }, [applyRecord])

  const sensorIds = sensorId ? [sensorId] : []
  const { isConnected } = useSensorSocket({ sensorIds, onSensorUpdate: handleUpdate })

  const dispatchCommand = useCallback(async (body: { action?: "press"; state?: boolean; value?: number }) => {
    if (!sensorId) return
    setState((prev) => {
      const base = prev.ownerId === sensorId ? prev : emptyState(sensorId, boundsRef.current.min)
      return { ...base, sending: true, error: null }
    })
    try {
      if (shareAuth?.token) {
        await apiShared.sendActuatorCommand(shareAuth.token, sensorId, body, shareAuth.shareToken)
      } else {
        await apiCommands.sendActuatorCommand(sensorId, body)
      }
      const nowTs = getColombiaTimestamp()
      setState((prev) => {
        const base = prev.ownerId === sensorId ? prev : emptyState(sensorId, boundsRef.current.min)
        return {
          ...base,
          ...(typeof body.state === "boolean" ? { switchState: body.state } : null),
          ...(typeof body.value === "number" ? { sliderValue: body.value } : null),
          ...(body.action === "press" ? { lastPulseAt: nowTs } : null),
          lastUpdate: nowTs,
          sending: false,
        }
      })
    } catch (err: unknown) {
      let msg = "No se pudo enviar el comando MQTT"
      if (axios.isAxiosError(err)) {
        msg = String(err.response?.data?.msg ?? err.response?.data?.message ?? msg)
      }
      setState((prev) => {
        const base = prev.ownerId === sensorId ? prev : emptyState(sensorId, boundsRef.current.min)
        return { ...base, sending: false, error: msg }
      })
    }
  }, [sensorId, shareAuth])

  const triggerPulse = useCallback(() => dispatchCommand({ action: "press" }), [dispatchCommand])
  const toggleSwitch = useCallback((next: boolean) => dispatchCommand({ state: next }), [dispatchCommand])
  const commitSlider = useCallback((next: number) => dispatchCommand({ value: next }), [dispatchCommand])

  const activeState = state.ownerId === sensorId ? state : emptyState(sensorId, min)

  return {
    ...activeState,
    controlType,
    min,
    max,
    step: Number.isFinite(config?.step) && Number(config!.step) > 0 ? Number(config!.step) : 1,
    unit: config?.unit ?? "",
    mqttTopic: config?.mqtt_topic ?? (sensorId ? `actuator/${sensorId}` : ""),
    isConnected,
    triggerPulse,
    toggleSwitch,
    commitSlider,
  }
}
