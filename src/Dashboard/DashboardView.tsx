import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { useLocation, useParams, Navigate } from "react-router-dom"
import { ArrowLeft, Settings2, GripVertical, Pencil, Lock, RotateCcw, Share2, Cloud, CloudOff, AlertTriangle, Cpu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SensorSocketProvider } from "./contexts/SensorSocketProvider"
import { SensorRuntimeHost } from "./components/SensorRuntimeHost"
import { WidgetGridContainer, type CellTarget, type DragPayload, type GridPreviewPositions } from "./components/WidgetGridContainer"
import { SensorControlBar, UnifiedWidgetCard } from "./widgets/UnifiedWidgetCard"
import {
  ALL_WIDGET_IDS_BY_DOMAIN,
  defaultWidgetIdsForDomain,
  getWidgetLabel,
  type DashboardSensorItem,
  type DomainKey,
} from "./widgets/widgetDefs"
import {
  spanOfKey,
  splitItemKey,
  UNIFIED_ORDER_KEY,
  useDashboardLayout,
  useGridColumns,
} from "./hooks/useDashboardLayout"
import { useDashboardSync, type DashboardSnapshot } from "./hooks/useDashboardSync"
import { DEFAULT_LIMITS } from "./hooks/usePersistedLimits"
import { ShareDialog } from "./components/ShareDialog"
import { DashboardSensorsDialog } from "./components/DashboardSensorsDialog"
import type { DashboardDto } from "@/api/dashboards"

const SPAN_BADGE: Record<number, string> = { 1: "S", 2: "M", 3: "L" }

interface RowBand { row: number; top: number; bottom: number }

const findGridEl = (): HTMLElement | null => {
  const grids = document.querySelectorAll<HTMLElement>("[data-grid-sensor]")
  for (const g of grids) {
    if (g.getAttribute("data-grid-sensor") === UNIFIED_ORDER_KEY) return g
  }
  return null
}

const snapshotRowBands = (
  gridEl: HTMLElement,
  rowsMap: Record<string, number | null>,
): RowBand[] => {
  const gridRect = gridEl.getBoundingClientRect()
  const byRow = new Map<number, { top: number; bottom: number }>()
  const cards = gridEl.querySelectorAll<HTMLElement>("[data-grid-widget]")
  cards.forEach((c) => {
    const key = c.getAttribute("data-grid-widget")
    if (!key) return
    const r = rowsMap[key] ?? 0
    const rect = c.getBoundingClientRect()
    const top = rect.top - gridRect.top
    const bottom = rect.bottom - gridRect.top
    const prev = byRow.get(r)
    if (!prev) {
      byRow.set(r, { top, bottom })
    } else {
      byRow.set(r, { top: Math.min(prev.top, top), bottom: Math.max(prev.bottom, bottom) })
    }
  })
  return [...byRow.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([row, b]) => ({ row, ...b }))
}

const defaultSetFor = (domain: DomainKey): Set<string> =>
  new Set(defaultWidgetIdsForDomain(domain))

const DashboardContent = ({
  dashboardId,
  initialSensors,
}: {
  dashboardId: string | null
  initialSensors: DashboardSensorItem[]
}) => {
  const [sensors, setSensors] = useState<DashboardSensorItem[]>(initialSensors)
  const [dashboardName, setDashboardName] = useState("Mi dashboard")
  const [limitsTick, setLimitsTick] = useState(0)
  const [shareOpen, setShareOpen] = useState(false)
  const [sensorsOpen, setSensorsOpen] = useState(false)

  const [widgetConfig, setWidgetConfig] = useState<Map<string, Set<string>>>(() => {
    const map = new Map<string, Set<string>>()
    initialSensors.forEach((s) => {
      map.set(s.id, defaultSetFor(s.domain))
    })
    return map
  })

  const [editing, setEditing] = useState(false)
  const [drag, setDrag] = useState<DragPayload | null>(null)
  const [cellTarget, setCellTarget] = useState<CellTarget | null>(null)

  const toggleWidget = useCallback((sensorId: string, widgetId: string) => {
    setWidgetConfig((prev) => {
      const next = new Map(prev)
      const current = next.get(sensorId) ?? new Set<string>()
      const updated = new Set(current)
      if (updated.has(widgetId)) {
        updated.delete(widgetId)
      } else {
        updated.add(widgetId)
      }
      next.set(sensorId, updated)
      return next
    })
  }, [])

  const handleRestore = useCallback((sensorId: string, domain: DomainKey) => {
    setWidgetConfig((prev) => {
      const next = new Map(prev)
      next.set(sensorId, defaultSetFor(domain))
      return next
    })
  }, [])

  const handleUpdateSensors = useCallback((nextSensors: DashboardSensorItem[]) => {
    setSensors(nextSensors)
    setWidgetConfig((prev) => {
      const next = new Map<string, Set<string>>()
      nextSensors.forEach((s) => {
        next.set(s.id, prev.get(s.id) ?? defaultSetFor(s.domain))
      })
      return next
    })
  }, [])

  const allSensorIds = useMemo(() => sensors.map((s) => s.id), [sensors])
  const sensorById = useMemo(() => new Map(sensors.map((s) => [s.id, s])), [sensors])
  const columns = useGridColumns()

  const enabledBySensor = useMemo(() => {
    const map = new Map<string, string[]>()
    sensors.forEach((s) => {
      const allIds = ALL_WIDGET_IDS_BY_DOMAIN[s.domain] ?? []
      const enabled = widgetConfig.get(s.id) ?? defaultSetFor(s.domain)
      map.set(s.id, allIds.filter((id) => enabled.has(id)))
    })
    return map
  }, [sensors, widgetConfig])

  const domainOf = useCallback(
    (sensorId: string) => sensorById.get(sensorId)?.domain ?? null,
    [sensorById],
  )

  const storageScope = dashboardId ? `id:${dashboardId}` : "local"

  const {
    orderedSensors, unifiedOrder, placeItem, setSize, setCol, stepItem,
    simulateUnifiedPlacement, hydrate, persisted, sizes, cols, rows, reset,
  } = useDashboardLayout(allSensorIds, enabledBySensor, domainOf, columns, storageScope)

  useEffect(() => {
    const bump = () => setLimitsTick((t) => t + 1)
    window.addEventListener("dataiot:limits-changed", bump)
    return () => window.removeEventListener("dataiot:limits-changed", bump)
  }, [])

  const readLimitsSnapshot = useCallback((list: DashboardSensorItem[]) => {
    const out: DashboardSnapshot["limits"] = {}
    list.forEach((s) => {
      try {
        const raw = localStorage.getItem(`dataiot:limits:${s.id}`)
        out[s.id] = raw ? { ...DEFAULT_LIMITS, ...JSON.parse(raw) } : { ...DEFAULT_LIMITS }
      } catch {
        out[s.id] = { ...DEFAULT_LIMITS }
      }
    })
    return out
  }, [])

  const snapshot = useMemo<DashboardSnapshot>(() => {
    const wc: Record<string, string[]> = {}
    widgetConfig.forEach((set, sid) => {
      wc[sid] = [...set]
    })
    return {
      name: dashboardName,
      gridVersion: 5,
      sensors: sensors.map((s) => ({
        ...s,
        areaName: s.areaName ?? "",
        sedeName: s.sedeName ?? "",
      })),
      sensorOrder: orderedSensors,
      widgetConfig: wc,
      layout: {
        order: { [UNIFIED_ORDER_KEY]: unifiedOrder },
        sizes: { ...persisted.sizes },
        cols: { ...persisted.cols },
        rows: { ...persisted.rows },
      },
      limits: readLimitsSnapshot(sensors),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sensors, orderedSensors, unifiedOrder, widgetConfig, persisted, limitsTick, dashboardName])

  const handleRemoteLoad = useCallback((remote: DashboardDto) => {
    const remoteSensors = (remote.sensors ?? []) as DashboardSensorItem[]
    const wc = new Map<string, Set<string>>()
    const remoteEnabled = new Map<string, string[]>()
    const remoteWc = remote.widgetConfig ?? {}
    remoteSensors.forEach((s) => {
      const set = Object.prototype.hasOwnProperty.call(remoteWc, s.id)
        ? new Set(remoteWc[s.id] ?? [])
        : defaultSetFor(s.domain)
      wc.set(s.id, set)
      const allIds = ALL_WIDGET_IDS_BY_DOMAIN[s.domain] ?? []
      remoteEnabled.set(s.id, allIds.filter((id) => set.has(id)))
    })

    // Siembra límites remotos ANTES de montar SensorRuntimeHost
    try {
      Object.entries(remote.limits ?? {}).forEach(([sid, limits]) => {
        localStorage.setItem(`dataiot:limits:${sid}`, JSON.stringify(limits))
      })
    } catch { /* ignore */ }

    setSensors(remoteSensors)
    setDashboardName(remote.name || "Mi dashboard")
    setWidgetConfig(wc)
    hydrate(
      {
        order: remote.layout?.order,
        sizes: remote.layout?.sizes,
        cols: remote.layout?.cols,
        rows: remote.layout?.rows,
        sensorOrder: remote.sensorOrder,
      },
      remoteSensors.map((s) => s.id),
      remoteEnabled,
    )
  }, [hydrate])

  const {
    status: syncStatus, error: syncError, conflictRemote, acceptRemote, forceSave,
  } = useDashboardSync({
    dashboardId,
    enabled: true,
    snapshot,
    onRemoteLoad: handleRemoteLoad,
  })

  const syncReady = !dashboardId || syncStatus !== "loading"

  const orderedSensorConfigs = useMemo(
    () => orderedSensors.map((id) => sensorById.get(id)).filter((s): s is DashboardSensorItem => Boolean(s)),
    [orderedSensors, sensorById],
  )

  // ---- Arrastre unificado por Pointer Events ----
  const pointerInfoRef = useRef<{ itemKey: string; startX: number; startY: number; active: boolean } | null>(null)
  const rowBandsRef = useRef<RowBand[]>([])
  const dragGridElRef = useRef<HTMLElement | null>(null)
  const dragOverlayRef = useRef<HTMLDivElement | null>(null)
  const sizesRef = useRef(sizes)
  const rowsRef = useRef(rows)
  const columnsRef = useRef(columns)
  const dragRef = useRef<DragPayload | null>(null)
  const cellTargetRef = useRef<CellTarget | null>(null)
  const unifiedOrderRef = useRef(unifiedOrder)
  const sensorByIdRef = useRef(sensorById)
  const editingRef = useRef(editing)

  useEffect(() => {
    sizesRef.current = sizes
    rowsRef.current = rows
    columnsRef.current = columns
    dragRef.current = drag
    cellTargetRef.current = cellTarget
    unifiedOrderRef.current = unifiedOrder
    sensorByIdRef.current = sensorById
    editingRef.current = editing
  }, [sizes, rows, columns, drag, cellTarget, unifiedOrder, sensorById, editing])

  const clearWidgetDrag = useCallback(() => {
    pointerInfoRef.current = null
    rowBandsRef.current = []
    dragGridElRef.current = null
    setDrag(null)
    setCellTarget(null)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") clearWidgetDrag()
    }
    window.addEventListener("blur", clearWidgetDrag)
    document.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("blur", clearWidgetDrag)
      document.removeEventListener("keydown", onKey)
    }
  }, [clearWidgetDrag])

  const computeCellTarget = useCallback((x: number, y: number): CellTarget | null => {
    const d = dragRef.current
    if (!d) return null

    const grid = dragGridElRef.current ?? findGridEl()
    if (!grid) return null
    const rect = grid.getBoundingClientRect()
    if (x < rect.left - 32 || x > rect.right + 32 || y < rect.top - 32 || y > rect.bottom + 96) {
      return null
    }

    const columnCount = Math.max(1, columnsRef.current)
    const effSpan = Math.min(d.span, columnCount)
    const maxStart = Math.max(1, columnCount + 1 - effSpan)
    const relX = Math.min(0.9999, Math.max(0, (x - rect.left) / Math.max(1, rect.width)))
    const col = Math.min(maxStart, Math.max(1, Math.floor(relX * maxStart) + 1))

    const el = document.elementFromPoint(x, y) as HTMLElement | null
    const endzone = el?.closest("[data-grid-endzone]") as HTMLElement | null
    const bands = rowBandsRef.current
    let requestedRow = 0
    if (endzone) {
      requestedRow = bands.length > 0 ? bands[bands.length - 1].row + 1 : 0
    } else if (bands.length > 0) {
      const relY = y - rect.top
      const last = bands[bands.length - 1]
      if (relY <= bands[0].top) {
        requestedRow = bands[0].row
      } else if (relY > last.bottom + 14) {
        requestedRow = last.row + 1
      } else {
        requestedRow = last.row
        for (let i = 0; i < bands.length; i++) {
          const cur = bands[i]
          const next = bands[i + 1]
          const limit = next ? (cur.bottom + next.top) / 2 : cur.bottom + 14
          if (relY <= limit) {
            requestedRow = cur.row
            break
          }
        }
      }
    }

    return { index: unifiedOrderRef.current.length, col, row: requestedRow }
  }, [])

  const commitWidgetDrop = useCallback((target: CellTarget | null) => {
    const d = dragRef.current
    if (!d || !target) { clearWidgetDrag(); return }
    placeItem(d.itemKey, target.col, target.row)
    clearWidgetDrag()
  }, [placeItem, clearWidgetDrag])

  const commitRef = useRef(commitWidgetDrop)
  const computeRef = useRef(computeCellTarget)
  useEffect(() => {
    commitRef.current = commitWidgetDrop
    computeRef.current = computeCellTarget
  }, [commitWidgetDrop, computeCellTarget])

  useEffect(() => {
    const moveOverlay = (x: number, y: number) => {
      if (dragOverlayRef.current) {
        dragOverlayRef.current.style.transform = `translate3d(${x + 14}px, ${y + 14}px, 0)`
      }
    }
    const onMove = (e: PointerEvent) => {
      const p = pointerInfoRef.current
      if (!p) return
      if (!p.active) {
        const dx = Math.abs(e.clientX - p.startX)
        const dy = Math.abs(e.clientY - p.startY)
        if (dx + dy < 5) return
        p.active = true
        const gridEl = findGridEl()
        dragGridElRef.current = gridEl
        rowBandsRef.current = gridEl ? snapshotRowBands(gridEl, rowsRef.current) : []
        const span = spanOfKey(p.itemKey, sizesRef.current)
        const parts = splitItemKey(p.itemKey)
        const sensor = parts ? sensorByIdRef.current.get(parts.sensorId) : undefined
        const label = parts
          ? `${getWidgetLabel(sensor?.domain, parts.widgetId)} · ${parts.sensorId}`
          : p.itemKey
        const payload: DragPayload = { itemKey: p.itemKey, span, title: label }
        dragRef.current = payload
        setDrag(payload)
        requestAnimationFrame(() => moveOverlay(e.clientX, e.clientY))
      } else {
        moveOverlay(e.clientX, e.clientY)
      }
      const t = computeRef.current(e.clientX, e.clientY)
      cellTargetRef.current = t
      setCellTarget((prev) =>
        prev != null && t != null &&
        prev.index === t.index && prev.col === t.col && prev.row === t.row
          ? prev
          : t,
      )
    }
    const onUp = (e: PointerEvent) => {
      const p = pointerInfoRef.current
      if (!p) return
      pointerInfoRef.current = null
      if (!p.active) return
      const t = computeRef.current(e.clientX, e.clientY) ?? cellTargetRef.current
      commitRef.current(t)
    }
    const onCancel = () => { pointerInfoRef.current = null; clearWidgetDrag() }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onCancel)
    return () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onCancel)
    }
  }, [clearWidgetDrag])

  const previewPositions = useMemo<GridPreviewPositions | null>(() => {
    if (!editing || !drag || !cellTarget || cellTarget.col == null) return null
    return simulateUnifiedPlacement(drag.itemKey, cellTarget.col, cellTarget.row)
  }, [editing, drag, cellTarget, simulateUnifiedPlacement])

  const handleWidgetPointerDown = useCallback((itemKey: string, e: ReactPointerEvent<HTMLElement>) => {
    if (!editingRef.current) return
    if ((e.target as HTMLElement).closest("button")) return
    e.preventDefault()
    pointerInfoRef.current = { itemKey, startX: e.clientX, startY: e.clientY, active: false }
  }, [])

  const syncBadge = dashboardId ? (
    <span
      title={syncStatus === "offline" ? (syncError ?? "Sin conexión") : `Sincronización: ${syncStatus}`}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
        syncStatus === "synced"
          ? "bg-emerald-100 text-emerald-700"
          : syncStatus === "saving" || syncStatus === "loading"
            ? "bg-amber-100 text-amber-700"
            : syncStatus === "conflict"
              ? "bg-red-100 text-red-700"
              : "bg-[#f1f5f9] text-[#64748b]"
      }`}
    >
      {syncStatus === "synced" ? (
        <><Cloud size={12} /> Guardado</>
      ) : syncStatus === "saving" || syncStatus === "loading" ? (
        <><Cloud size={12} /> {syncStatus === "loading" ? "Cargando…" : "Guardando…"}</>
      ) : syncStatus === "conflict" ? (
        <><AlertTriangle size={12} /> Conflicto</>
      ) : (
        <><CloudOff size={12} /> Local</>
      )}
    </span>
  ) : null

  return (
    <SensorSocketProvider sensorIds={allSensorIds}>
      <div className="w-full max-w-[1400px] mx-auto px-2 min-w-0 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <Settings2 size={22} className="text-[#00554f]" />
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-[#64748b]">Dashboard</p>
              <h1 className="text-xl font-semibold text-[#1e293b]">
                {dashboardId ? (
                  <input
                    value={dashboardName}
                    onChange={(e) => setDashboardName(e.target.value)}
                    className="bg-transparent border-b border-transparent hover:border-black/15 focus:border-[#00554f] focus:outline-none max-w-[320px]"
                    title="Nombre del dashboard (se guarda solo)"
                  />
                ) : (
                  <>Panel de Monitoreo</>
                )}{" "}
                — {sensors.length} sensor{sensors.length !== 1 ? "es" : ""}
              </h1>
            </div>
            {syncBadge}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              onClick={() => setSensorsOpen(true)}
              size="sm"
              variant="outline"
              className="h-8 gap-2 text-xs border-[#003d3a] text-[#003d3a] hover:bg-[#003d3a]/10"
            >
              <Cpu size={14} />
              Editar módulos
            </Button>
            {dashboardId && (
              <Button
                onClick={() => setShareOpen(true)}
                size="sm"
                variant="outline"
                className="h-8 gap-2 text-xs border-[#003d3a] text-[#003d3a] hover:bg-[#003d3a]/10"
              >
                <Share2 size={14} />
                Compartir
              </Button>
            )}
            <Button
              onClick={() => { setEditing((v) => !v); clearWidgetDrag() }}
              size="sm"
              className={`h-8 gap-2 ${editing ? "bg-[#00554f] text-white hover:bg-[#003d3a]" : "bg-white border border-[#003d3a] text-[#003d3a] hover:bg-[#003d3a]/10"}`}
            >
              {editing ? <Lock size={14} /> : <Pencil size={14} />}
              {editing ? "Bloquear" : "Editar layout"}
            </Button>
            {editing && (
              <Button onClick={reset} variant="outline" size="sm" className="h-8 gap-2 text-xs">
                <RotateCcw size={14} />
                Restablecer
              </Button>
            )}
            <Button
              onClick={() => window.history.back()}
              variant="outline"
              size="sm"
              className="h-8 gap-2 text-xs border-[#003d3a] text-[#003d3a] hover:bg-[#003d3a]/10"
            >
              <ArrowLeft size={14} />
              Volver
            </Button>
          </div>
        </div>

        {syncStatus === "conflict" && conflictRemote && (
          <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex flex-wrap items-center gap-2">
            <AlertTriangle size={14} />
            <span>
              Este dashboard cambió en otro dispositivo (
              {new Date(conflictRemote.updatedAt).toLocaleString()}). Elige qué conservar:
            </span>
            <Button onClick={acceptRemote} size="sm" variant="outline" className="h-7 text-xs">
              Usar la versión remota
            </Button>
            <Button onClick={forceSave} size="sm" className="h-7 text-xs bg-red-700 hover:bg-red-800 text-white">
              Forzar la mía
            </Button>
          </div>
        )}

        {syncStatus === "offline" && syncError && dashboardId && (
          <div className="rounded-[12px] border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 flex items-center gap-2">
            <CloudOff size={14} />
            <span>{syncError}</span>
          </div>
        )}

        {editing && (
          <div className="rounded-[12px] border border-dashed border-[#00554f]/40 bg-[#00554f]/5 px-4 py-3 text-xs text-[#00554f]">
            Grid combinado de 3 columnas: arrastra cualquier widget de cualquier sensor o actuador a la celda que quieras. Las flechas ◀ ▶ avanzan por columnas válidas y cambian de fila en los bordes. S/M/L ajustan el ancho (1, 2 o 3 columnas).
          </div>
        )}

        {!syncReady ? (
          <div className="rounded-[12px] border border-black/10 bg-white p-8 text-center text-sm text-[#64748b] animate-pulse">
            Cargando dashboard guardado…
          </div>
        ) : orderedSensorConfigs.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-black/10 bg-white p-8 text-center text-sm text-[#64748b]">
            Este dashboard no tiene sensores. Vuelve a Configurar Panel para agregarlos.
          </div>
        ) : (
          <SensorRuntimeHost sensors={orderedSensorConfigs}>
            <SensorControlBar
              sensors={orderedSensorConfigs}
              widgetConfig={widgetConfig}
              onToggleWidget={toggleWidget}
              onRestoreSensor={handleRestore}
            />

            {unifiedOrder.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-black/15 bg-white p-8 text-center text-sm text-[#64748b]">
                No hay widgets activos. Activa al menos uno en el panel superior de sensores.
              </div>
            ) : (
              <WidgetGridContainer
                gridId={UNIFIED_ORDER_KEY}
                editing={editing}
                columnCount={columns}
                items={unifiedOrder}
                sizes={sizes}
                cols={cols}
                rowsMap={rows}
                drag={drag}
                cellTarget={cellTarget}
                previewPositions={previewPositions}
                renderItem={(itemKey) => {
                  const parts = splitItemKey(itemKey)
                  if (!parts) return null
                  const sensor = sensorById.get(parts.sensorId)
                  if (!sensor) return null
                  return (
                    <UnifiedWidgetCard
                      itemKey={itemKey}
                      sensor={sensor}
                      widgetId={parts.widgetId}
                      editing={editing}
                      columnCount={columns}
                      sizes={sizes}
                      cols={cols}
                      isDragging={drag?.itemKey === itemKey}
                      onSizeChange={setSize}
                      onSetCol={setCol}
                      onStepItem={stepItem}
                      onPointerDown={handleWidgetPointerDown}
                    />
                  )
                }}
              />
            )}
          </SensorRuntimeHost>
        )}

        {drag && (
          <div
            ref={dragOverlayRef}
            className="fixed top-0 left-0 z-50 pointer-events-none rounded-[10px] border border-[#00554f] bg-white/95 px-3 py-2 shadow-lg flex items-center gap-2 text-xs font-semibold text-[#1e293b]"
          >
            <GripVertical size={14} className="text-[#00554f]" />
            <span>{drag.title ?? drag.itemKey}</span>
            <span className="rounded bg-[#00554f] px-1.5 py-0.5 text-[10px] font-bold text-white">
              {SPAN_BADGE[drag.span] ?? drag.span}
            </span>
          </div>
        )}
        <ShareDialog open={shareOpen} onOpenChange={setShareOpen} dashboardId={dashboardId} />
        <DashboardSensorsDialog
          open={sensorsOpen}
          onOpenChange={setSensorsOpen}
          currentSensors={sensors}
          onSave={handleUpdateSensors}
        />
      </div>
    </SensorSocketProvider>
  )
}

export const DashboardView = () => {
  const location = useLocation()
  const params = useParams<{ id?: string }>()
  const locationState = (location.state ?? {}) as { sensors?: DashboardSensorItem[]; dashboardId?: string }
  const dashboardId = params.id ?? locationState.dashboardId ?? null
  const initialSensors: DashboardSensorItem[] = locationState.sensors ?? []

  if (!dashboardId && initialSensors.length === 0) {
    return <Navigate to="/dashboard" replace />
  }

  return <DashboardContent key={dashboardId ?? "local"} dashboardId={dashboardId} initialSensors={initialSensors} />
}
