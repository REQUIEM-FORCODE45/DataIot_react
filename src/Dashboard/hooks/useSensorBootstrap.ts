import { useEffect, useRef } from "react"
import { apiCommands } from "@/api/Commands"
import { apiShared } from "@/api/shared"
import { useSharedSocket } from "@/Dashboard/contexts/SensorSocketContext"
import type { SensorHistoryRecord } from "@/types/sensor"
import { getColombiaTimestamp, normalizeMongoColombiaTs } from "./useColombiaTimestamp"

const DEFAULT_BOOTSTRAP_LIMIT = 50

export const parseNumericField = (val: unknown): number | null => {
  if (typeof val === "number" && Number.isFinite(val)) return val
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val)
    if (Number.isFinite(n)) return n
  }
  return null
}

export const extractRecordTimestamp = (record: Record<string, unknown>): string => {
  const raw =
    (typeof record.createAt === "string" ? record.createAt : null) ??
    (typeof record.createdAt === "string" ? record.createdAt : null) ??
    (typeof record.timestamp === "string" ? record.timestamp : null)
  return normalizeMongoColombiaTs(raw) ?? getColombiaTimestamp()
}

/**
 * Carga los últimos registros históricos del sensor al montar o cambiar `sensorId`.
 * Usa el endpoint privado (`/command/get/:id/:length/data`) o el público compartido
 * (`/api/shared/:token/sensors/:id/recent`) según el contexto del dashboard.
 * Entrega los registros ordenados cronológicamente (más antiguo → más reciente).
 */
export const useSensorBootstrap = (
  sensorId: string | null,
  onHydrate: (records: SensorHistoryRecord[]) => void,
  limit = DEFAULT_BOOTSTRAP_LIMIT
) => {
  const sharedCtx = useSharedSocket()
  const shareTokenParam = sharedCtx?.shareAuth?.token ?? null
  const shareUnlockJwt = sharedCtx?.shareAuth?.shareToken ?? null
  const onHydrateRef = useRef(onHydrate)

  useEffect(() => {
    onHydrateRef.current = onHydrate
  }, [onHydrate])

  useEffect(() => {
    if (!sensorId) return
    let cancelled = false

    const load = async () => {
      try {
        let rows: SensorHistoryRecord[] = []
        if (shareTokenParam) {
          const res = await apiShared.recent(shareTokenParam, sensorId, limit, shareUnlockJwt)
          rows = (res.data ?? []) as SensorHistoryRecord[]
        } else {
          const res = await apiCommands.getSensorHistory(sensorId, limit)
          rows = res.data?.data ?? []
        }
        if (cancelled) return
        const chronological = [...rows].reverse()
        onHydrateRef.current(chronological)
      } catch {
        // Silencioso: el socket en vivo sigue funcionando aunque no haya histórico previo
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [sensorId, shareTokenParam, shareUnlockJwt, limit])
}
