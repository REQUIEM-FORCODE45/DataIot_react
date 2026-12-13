import { useCallback, useEffect, useRef, useState } from "react"
import axios from "axios"
import { apiDashboards, type DashboardDto, type DashboardSensor } from "@/api/dashboards"
import type { PersistedLayout } from "./useDashboardLayout"

export type SyncStatus = "local" | "loading" | "synced" | "saving" | "offline" | "conflict"

export interface DashboardSnapshot {
  name: string
  gridVersion: number
  sensors: DashboardSensor[]
  sensorOrder: string[]
  widgetConfig: Record<string, string[]>
  layout: PersistedLayout
  limits: Record<string, { min: number; max: number; low: number; high: number }>
}

interface UseDashboardSyncOptions {
  dashboardId: string | null
  enabled: boolean
  snapshot: DashboardSnapshot
  onRemoteLoad: (remote: DashboardDto) => void
}

/** JSON con claves ordenadas: la comparación no depende del orden de inserción. */
const stableJson = (v: unknown): string => {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? ""
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`
  const entries = Object.entries(v as Record<string, unknown>)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, val]) => `${JSON.stringify(k)}:${stableJson(val)}`)
  return `{${entries.join(",")}}`
}

const snapshotOfDto = (dto: DashboardDto): DashboardSnapshot => ({
  name: dto.name,
  gridVersion: dto.gridVersion,
  sensors: dto.sensors ?? [],
  sensorOrder: dto.sensorOrder ?? [],
  widgetConfig: dto.widgetConfig ?? {},
  layout: dto.layout ?? { order: {}, sizes: {}, cols: {}, rows: {} },
  limits: dto.limits ?? {},
})

const AUTOSAVE_DELAY = 1000

export const useDashboardSync = ({ dashboardId, enabled, snapshot, onRemoteLoad }: UseDashboardSyncOptions) => {
  const [status, setStatus] = useState<SyncStatus>(dashboardId && enabled ? "loading" : "local")
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [conflictRemote, setConflictRemote] = useState<DashboardDto | null>(null)
  const [error, setError] = useState<string | null>(null)

  const readyRef = useRef(false)
  const lastSyncedJsonRef = useRef<string | null>(null)
  const timerRef = useRef<number | null>(null)
  const onRemoteLoadRef = useRef(onRemoteLoad)
  onRemoteLoadRef.current = onRemoteLoad
  const snapshotRef = useRef(snapshot)
  snapshotRef.current = snapshot

  // Carga inicial por dashboardId
  useEffect(() => {
    if (!dashboardId || !enabled) {
      setStatus(dashboardId ? "local" : "local")
      readyRef.current = false
      lastSyncedJsonRef.current = null
      setUpdatedAt(null)
      setConflictRemote(null)
      setError(null)
      return
    }
    let cancelled = false
    readyRef.current = false
    setStatus("loading")
    setError(null)
    apiDashboards
      .get(dashboardId)
      .then((res) => {
        if (cancelled) return
        lastSyncedJsonRef.current = stableJson(snapshotOfDto(res.dashboard))
        setUpdatedAt(res.dashboard.updatedAt)
        setConflictRemote(null)
        setStatus("synced")
        readyRef.current = true
        onRemoteLoadRef.current(res.dashboard)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (axios.isAxiosError(err) && err.response?.status === 404) {
          setError("El dashboard ya no existe en el servidor")
        } else if (axios.isAxiosError(err) && err.response?.status === 403) {
          setError("Sin permiso para ver este dashboard")
        } else {
          setError("Sin conexión: trabajando con la copia local")
        }
        setStatus("offline")
      })
    return () => {
      cancelled = true
    }
  }, [dashboardId, enabled])

  // Autoguardado con debounce ante cambios del snapshot
  useEffect(() => {
    if (!dashboardId || !enabled || !readyRef.current) return
    const json = stableJson(snapshotRef.current)
    if (lastSyncedJsonRef.current === json) return
    if (timerRef.current) window.clearTimeout(timerRef.current)
    setStatus((s) => (s === "conflict" ? s : "saving"))
    timerRef.current = window.setTimeout(async () => {
      const current = snapshotRef.current
      try {
        const res = await apiDashboards.update(dashboardId, {
          ...current,
          updatedAt: updatedAt ?? undefined,
        })
        lastSyncedJsonRef.current = stableJson(snapshotOfDto(res.dashboard))
        setUpdatedAt(res.dashboard.updatedAt)
        setConflictRemote(null)
        setError(null)
        setStatus("synced")
      } catch (err: unknown) {
        if (axios.isAxiosError(err) && err.response?.status === 409) {
          const remote = err.response.data?.dashboard as DashboardDto | undefined
          if (remote) setConflictRemote(remote)
          setStatus("conflict")
        } else {
          setError("Sin conexión: cambios guardados solo en este navegador")
          setStatus("offline")
          // Reintentar en el próximo cambio: no marcar como sincronizado
        }
      }
    }, AUTOSAVE_DELAY)
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableJson(snapshot), dashboardId, enabled])

  const saveNow = useCallback(async () => {
    if (!dashboardId || !enabled) return
    if (timerRef.current) window.clearTimeout(timerRef.current)
    setStatus("saving")
    try {
      const res = await apiDashboards.update(dashboardId, {
        ...snapshotRef.current,
        updatedAt: updatedAt ?? undefined,
      })
      lastSyncedJsonRef.current = stableJson(snapshotOfDto(res.dashboard))
      setUpdatedAt(res.dashboard.updatedAt)
      setConflictRemote(null)
      setError(null)
      setStatus("synced")
      readyRef.current = true
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        const remote = err.response.data?.dashboard as DashboardDto | undefined
        if (remote) setConflictRemote(remote)
        setStatus("conflict")
      } else {
        setError("Sin conexión: cambios guardados solo en este navegador")
        setStatus("offline")
      }
    }
  }, [dashboardId, enabled, updatedAt])

  const acceptRemote = useCallback(() => {
    if (!conflictRemote) return
    lastSyncedJsonRef.current = stableJson(snapshotOfDto(conflictRemote))
    setUpdatedAt(conflictRemote.updatedAt)
    setConflictRemote(null)
    setError(null)
    setStatus("synced")
    readyRef.current = true
    onRemoteLoadRef.current(conflictRemote)
  }, [conflictRemote])

  const forceSave = useCallback(async () => {
    if (!dashboardId || !enabled) return
    setStatus("saving")
    try {
      // Sin updatedAt el servidor no detecta conflicto: gana lo local
      const { ...current } = snapshotRef.current
      const res = await apiDashboards.update(dashboardId, current)
      lastSyncedJsonRef.current = stableJson(snapshotOfDto(res.dashboard))
      setUpdatedAt(res.dashboard.updatedAt)
      setConflictRemote(null)
      setError(null)
      setStatus("synced")
      readyRef.current = true
    } catch {
      setError("Sin conexión: cambios guardados solo en este navegador")
      setStatus("offline")
    }
  }, [dashboardId, enabled])

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [])

  return { status, updatedAt, conflictRemote, error, saveNow, acceptRemote, forceSave }
}
