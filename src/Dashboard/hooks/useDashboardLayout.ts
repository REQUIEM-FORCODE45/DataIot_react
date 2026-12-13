import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ALL_WIDGET_IDS_BY_DOMAIN as DOMAIN_ORDER_LIST, type DomainKey } from "../widgets/widgetDefs"

/** Grid fijo de 3 columnas (filas ilimitadas). Spans: 1 (S) | 2 (M) | 3 (L). */
export type WidgetSpan = 1 | 2 | 3
export type DropPosition = "before" | "after"

export const GRID_COLS = 3
export const UNIFIED_ORDER_KEY = "__unified__"

const LAYOUT_KEY_PREFIX = "dataiot:grid-layout:v5"
const SENSOR_ORDER_KEY_PREFIX = "dataiot:sensor-order:v2"
const LEGACY_LAYOUT_KEYS = [
  "dataiot:grid-layout:v5",
  "dataiot:grid-layout:v4",
  "dataiot:grid-layout:v3",
  "dataiot:grid-layout:v2",
  "dataiot:grid-layout:v1",
]
const LEGACY_SENSOR_ORDER_KEYS = ["dataiot:sensor-order:v2", "dataiot:sensor-order:v1"]

export interface PersistedLayout {
  order: Record<string, string[]>
  sizes: Record<string, WidgetSpan>
  cols: Record<string, number | null>
  rows: Record<string, number | null>
}

export interface HydrateLayoutInput {
  order?: Record<string, string[]>
  sizes?: Record<string, WidgetSpan>
  cols?: Record<string, number | null>
  rows?: Record<string, number | null>
  sensorOrder?: string[]
}

export const DEFAULT_ORDER_BY_DOMAIN: Record<string, string[]> = DOMAIN_ORDER_LIST

export const makeItemKey = (sensorId: string, widgetId: string): string =>
  `${sensorId}::${widgetId}`

export const splitItemKey = (itemKey: string): { sensorId: string; widgetId: string } | null => {
  const idx = itemKey.indexOf("::")
  if (idx <= 0 || idx + 2 >= itemKey.length) return null
  return { sensorId: itemKey.slice(0, idx), widgetId: itemKey.slice(idx + 2) }
}

const layoutStorageKey = (scope?: string | null): string =>
  `${LAYOUT_KEY_PREFIX}:${scope || "local"}`

const sensorOrderStorageKey = (scope?: string | null): string =>
  `${SENSOR_ORDER_KEY_PREFIX}:${scope || "local"}`

const readKey = (key: string): string | null => {
  try { return localStorage.getItem(key) } catch { return null }
}

const migrateSpan = (v: unknown): WidgetSpan => {
  if (v === 1 || v === 2 || v === 3) return v
  if (v === 4) return 1
  if (v === 6 || v === 8) return 2
  return 3
}

export const DEFAULT_SPANS: Record<string, WidgetSpan> = {
  summary: 3,
  gauge: 1,
  cooling: 1,
  excursion: 1,
  history: 3,
  powers: 2,
  efficiency: 1,
  imbalance: 2,
  voltage: 3,
  frequency: 1,
  co2: 1,
  comfort: 2,
  correlation: 3,
  control: 1,
}

export const spanOfKey = (itemKey: string, sizes: Record<string, WidgetSpan>): WidgetSpan => {
  const key = itemKey.includes("::") ? itemKey.split("::")[1] : itemKey
  return sizes[itemKey] ?? DEFAULT_SPANS[key] ?? 2
}

export const spanClassForSpan = (span: WidgetSpan): string => {
  switch (span) {
    case 1: return "col-span-1"
    case 2: return "col-span-1 md:col-span-2"
    case 3: return "col-span-1 md:col-span-2 xl:col-span-3"
    default: return "col-span-1"
  }
}

export const getSpanClass = (itemKey: string, sizes: Record<string, WidgetSpan>): string =>
  spanClassForSpan(spanOfKey(itemKey, sizes))

export const maxStartFor = (span: WidgetSpan, columnCount: number = GRID_COLS): number =>
  Math.max(1, Math.max(1, columnCount) + 1 - Math.min(span, Math.max(1, columnCount)))

const clampNum = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))

const sanitizeLayout = (parsed: PersistedLayout): PersistedLayout => {
  const sizes: Record<string, WidgetSpan> = {}
  Object.entries(parsed.sizes ?? {}).forEach(([k, v]) => {
    sizes[k] = migrateSpan(v)
  })

  const cols: Record<string, number | null> = {}
  Object.entries(parsed.cols ?? {}).forEach(([k, v]) => {
    if (v == null || typeof v !== "number" || !Number.isFinite(v)) return
    const span = spanOfKey(k, sizes)
    const maxStart = GRID_COLS + 1 - span
    cols[k] = clampNum(Math.floor(v), 1, Math.max(1, maxStart))
  })

  const rows: Record<string, number | null> = {}
  Object.entries(parsed.rows ?? {}).forEach(([k, v]) => {
    if (v == null || typeof v !== "number" || !Number.isFinite(v) || v < 0) return
    if (cols[k] == null) return
    rows[k] = Math.floor(v)
  })

  const order: Record<string, string[]> = {}
  Object.entries(parsed.order ?? {}).forEach(([bucket, ids]) => {
    if (Array.isArray(ids)) {
      order[bucket] = ids.filter((id) => typeof id === "string" && !id.startsWith("__gap_"))
    }
  })

  return { order, sizes, cols, rows }
}

const loadLayout = (scope?: string | null): PersistedLayout => {
  const fallback: PersistedLayout = { order: {}, sizes: {}, cols: {}, rows: {} }
  try {
    const scopedRaw = readKey(layoutStorageKey(scope))
    const raw = scopedRaw ?? (!scope ? LEGACY_LAYOUT_KEYS.map(readKey).find(Boolean) ?? null : null)
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedLayout
      if (parsed && typeof parsed === "object") return sanitizeLayout(parsed)
    }
  } catch { /* ignore */ }
  return fallback
}

const loadSensorOrder = (scope?: string | null): string[] => {
  try {
    const scopedRaw = readKey(sensorOrderStorageKey(scope))
    const raw = scopedRaw ?? (!scope ? LEGACY_SENSOR_ORDER_KEYS.map(readKey).find(Boolean) ?? null : null)
    if (raw) {
      const parsed = JSON.parse(raw) as string[]
      if (Array.isArray(parsed)) return parsed
    }
  } catch { /* ignore */ }
  return []
}

export interface VisualCell {
  id: string
  row: number
  col: number
  span: WidgetSpan
}

interface GridSim {
  pos: Map<string, { row: number; col: number; span: WidgetSpan }>
  rows: (string | null)[][]
}

/**
 * ÚNICA fuente de verdad de colocación en el grid combinado (1..3 columnas según breakpoint).
 * Cada elemento en `orderedKeys` tiene el formato `"${sensorId}::${widgetId}"`.
 * - El widget prioritario (arrastrado o recién redimensionado) conserva su celda (row, col).
 * - Los desplazados intentan deslizarse primero en su misma fila, luego subir si dejaron
 *   espacio arriba (`movedFromRow < targetRow`) o bajar a la siguiente fila libre.
 * - Al finalizar compacta filas completamente vacías.
 */
export const resolveUnifiedGrid = (
  orderedKeys: string[],
  sizes: Record<string, WidgetSpan>,
  cols: Record<string, number | null>,
  rowsMap: Record<string, number | null>,
  priorityKey?: string,
  columnCount: number = GRID_COLS,
  movedFromRow?: number | null,
): {
  pos: Map<string, { row: number; col: number; span: WidgetSpan }>
  gridRows: (string | null)[][]
  cols: Record<string, number | null>
  rows: Record<string, number | null>
  visualOrder: string[]
} => {
  const MAX = Math.max(1, Math.floor(columnCount))
  const effSpan = (span: WidgetSpan): number => Math.min(span, MAX)
  const hasPriority = Boolean(priorityKey && orderedKeys.includes(priorityKey))
  const processing = hasPriority
    ? [priorityKey!, ...orderedKeys.filter((k) => k !== priorityKey)]
    : orderedKeys

  const priorityTargetRow =
    hasPriority && rowsMap[priorityKey!] != null && Number.isFinite(rowsMap[priorityKey!])
      ? Math.max(0, Math.floor(rowsMap[priorityKey!]!))
      : null
  const movedDown =
    hasPriority &&
    movedFromRow != null &&
    priorityTargetRow != null &&
    priorityTargetRow > movedFromRow

  const gridRows: (string | null)[][] = []
  const rawPos = new Map<string, { row: number; col: number; span: WidgetSpan }>()

  const ensure = (r: number): void => {
    while (gridRows.length <= r) gridRows.push(Array<string | null>(MAX).fill(null))
  }
  const fits = (r: number, c: number, span: number): boolean => {
    if (c < 1 || c + span - 1 > MAX) return false
    ensure(r)
    for (let i = 0; i < span; i++) if (gridRows[r][c + i - 1] !== null) return false
    return true
  }
  const take = (r: number, c: number, span: number, itemKey: string): void => {
    ensure(r)
    for (let i = 0; i < span; i++) gridRows[r][c + i - 1] = itemKey
  }

  const orderedColsNear = (preferredCol: number, maxStart: number): number[] => {
    const all: number[] = []
    for (let c = 1; c <= maxStart; c++) all.push(c)
    return all.sort((a, b) => Math.abs(a - preferredCol) - Math.abs(b - preferredCol) || a - b)
  }

  processing.forEach((key) => {
    const span = effSpan(spanOfKey(key, sizes))
    const maxStart = MAX + 1 - span
    const reqC = cols[key] ?? null
    const reqR = rowsMap[key] ?? null
    let row = 0
    let col = 1

    if (key === priorityKey && reqC != null) {
      col = clampNum(reqC, 1, Math.max(1, maxStart))
      row = reqR != null && Number.isFinite(reqR) ? Math.max(0, Math.floor(reqR)) : 0
      ensure(row)
      while (!fits(row, col, span)) {
        row += 1
        ensure(row)
      }
    } else if (reqC != null) {
      const prefCol = clampNum(reqC, 1, Math.max(1, maxStart))
      const baseRow = reqR != null && Number.isFinite(reqR) ? Math.max(0, Math.floor(reqR)) : 0
      let found = false

      const sameRowCols = orderedColsNear(prefCol, maxStart)
      for (const c of sameRowCols) {
        if (fits(baseRow, c, span)) {
          row = baseRow
          col = c
          found = true
          break
        }
      }

      if (!found && movedDown && movedFromRow != null && baseRow > movedFromRow) {
        for (let r = movedFromRow; r < baseRow && !found; r++) {
          for (const c of sameRowCols) {
            if (fits(r, c, span)) {
              row = r
              col = c
              found = true
              break
            }
          }
        }
      }

      if (!found) {
        let r = baseRow + 1
        while (!found) {
          for (let c = 1; c <= maxStart; c++) {
            if (fits(r, c, span)) {
              row = r
              col = c
              found = true
              break
            }
          }
          if (!found) r += 1
        }
      }
    } else {
      let found = false
      while (!found) {
        for (let c = 1; c <= maxStart && !found; c++) {
          if (fits(row, c, span)) {
            col = c
            found = true
          }
        }
        if (!found) row += 1
      }
    }

    take(row, col, span, key)
    rawPos.set(key, { row, col, span: span as WidgetSpan })
  })

  // Compactar filas completamente vacías para evitar huecos muertos verticales
  const rowRemap = new Map<number, number>()
  const compactGridRows: (string | null)[][] = []
  gridRows.forEach((cells, rawR) => {
    if (cells.some((c) => c !== null)) {
      rowRemap.set(rawR, compactGridRows.length)
      compactGridRows.push(cells)
    }
  })

  const pos = new Map<string, { row: number; col: number; span: WidgetSpan }>()
  const outCols: Record<string, number | null> = {}
  const outRows: Record<string, number | null> = {}

  rawPos.forEach((p, key) => {
    const compactedRow = rowRemap.get(p.row) ?? p.row
    pos.set(key, { ...p, row: compactedRow })
    outCols[key] = p.col
    outRows[key] = compactedRow
  })

  const visualOrder = [...pos.entries()]
    .map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => a.row - b.row || a.col - b.col)
    .map((c) => c.id)

  return { pos, gridRows: compactGridRows, cols: outCols, rows: outRows, visualOrder }
}

const simulateGrid = (
  orderedKeys: string[],
  sizes: Record<string, WidgetSpan>,
  cols: Record<string, number | null>,
  rowsMap: Record<string, number | null>,
  priorityKey?: string,
  columnCount: number = GRID_COLS,
  movedFromRow?: number | null,
): GridSim => {
  const { pos, gridRows } = resolveUnifiedGrid(
    orderedKeys,
    sizes,
    cols,
    rowsMap,
    priorityKey,
    columnCount,
    movedFromRow,
  )
  return { pos, rows: gridRows }
}

const canonicalForDomain = (enabled: string[], domain: string | null): string[] => {
  const canonical = (domain && DEFAULT_ORDER_BY_DOMAIN[domain]) ?? null
  if (!canonical) return [...enabled]
  const rank = new Map(canonical.map((id, i) => [id, i]))
  return [...enabled].sort((a, b) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999))
}

const mergeWithCanonical = (saved: string[], enabled: string[], canonical: string[]): string[] => {
  const kept = saved.filter((id) => enabled.includes(id))
  const missing = enabled.filter((id) => !kept.includes(id))
  if (missing.length === 0) return kept
  const rank = new Map(canonical.map((id, i) => [id, i]))
  const result = [...kept]
  missing
    .sort((a, b) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999))
    .forEach((id) => {
      const r = rank.get(id) ?? 999
      let insertAt = result.length
      for (let i = 0; i < result.length; i++) {
        if ((rank.get(result[i]) ?? 999) > r) { insertAt = i; break }
      }
      result.splice(insertAt, 0, id)
    })
  return result
}

/**
 * Construye la lista plana de keys `"sensorId::widgetId"` y migra layouts
 * heredados por sensor (si aún no existe `order.__unified__`), evitando choques de fila 0.
 */
const buildUnifiedPlan = (
  savedLayout: PersistedLayout,
  orderedSensors: string[],
  enabledBySensor: Map<string, string[]>,
  domainOf: (sensorId: string) => DomainKey | string | null,
  columnCount: number,
): {
  orderedKeys: string[]
  cols: Record<string, number | null>
  rows: Record<string, number | null>
} => {
  const canonicalFlat: string[] = []
  const perSensorOrder = new Map<string, string[]>()

  orderedSensors.forEach((sid) => {
    const enabled = enabledBySensor.get(sid) ?? []
    const canonical = canonicalForDomain(enabled, domainOf(sid))
    const legacySaved = savedLayout.order[sid]
    const merged = legacySaved && legacySaved.length > 0
      ? mergeWithCanonical(legacySaved, enabled, canonical)
      : canonical
    const keys = merged.map((wid) => makeItemKey(sid, wid))
    perSensorOrder.set(sid, keys)
    canonicalFlat.push(...keys)
  })

  const enabledSet = new Set(canonicalFlat)
  const savedUnified = savedLayout.order[UNIFIED_ORDER_KEY]

  if (Array.isArray(savedUnified) && savedUnified.length > 0) {
    const seen = new Set<string>()
    const kept: string[] = []
    savedUnified.forEach((k) => {
      if (enabledSet.has(k) && !seen.has(k)) {
        seen.add(k)
        kept.push(k)
      }
    })
    const missing = canonicalFlat.filter((k) => !seen.has(k))
    return {
      orderedKeys: [...kept, ...missing],
      cols: savedLayout.cols,
      rows: savedLayout.rows,
    }
  }

  // Migración limpia de dashboards antiguos (sin __unified__):
  // resuelve cada sensor por separado y desplaza sus filas secuencialmente.
  const migratedCols: Record<string, number | null> = {}
  const migratedRows: Record<string, number | null> = {}
  const migratedOrder: string[] = []
  let rowOffset = 0

  orderedSensors.forEach((sid) => {
    const keys = perSensorOrder.get(sid) ?? []
    if (keys.length === 0) return
    const sub = resolveUnifiedGrid(keys, savedLayout.sizes, savedLayout.cols, savedLayout.rows, undefined, columnCount)
    sub.visualOrder.forEach((k) => {
      const cell = sub.pos.get(k)
      if (!cell) return
      migratedOrder.push(k)
      migratedCols[k] = cell.col
      migratedRows[k] = cell.row + rowOffset
    })
    rowOffset += sub.gridRows.length
  })

  return { orderedKeys: migratedOrder, cols: migratedCols, rows: migratedRows }
}

/**
 * Helper puro para que vistas de solo lectura (ej. SharedDashboardPage) resuelvan
 * las posiciones exactas según el `columnCount` del dispositivo visitante.
 */
export const computeUnifiedLayout = (
  inputLayout: HydrateLayoutInput | undefined,
  sensors: Array<{ id: string; domain: DomainKey | string }>,
  enabledBySensor: Map<string, string[]>,
  columnCount: number,
  sensorOrder?: string[],
) => {
  const sanitized = sanitizeLayout({
    order: inputLayout?.order ?? {},
    sizes: (inputLayout?.sizes ?? {}) as Record<string, WidgetSpan>,
    cols: inputLayout?.cols ?? {},
    rows: inputLayout?.rows ?? {},
  })
  const allIds = sensors.map((s) => s.id)
  const savedSens = (sensorOrder ?? inputLayout?.sensorOrder ?? []).filter((id) => allIds.includes(id))
  const orderedSensors = [...savedSens, ...allIds.filter((id) => !savedSens.includes(id))]
  const domainMap = new Map(sensors.map((s) => [s.id, s.domain]))

  const plan = buildUnifiedPlan(
    sanitized,
    orderedSensors,
    enabledBySensor,
    (sid) => domainMap.get(sid) ?? null,
    columnCount,
  )
  const resolved = resolveUnifiedGrid(
    plan.orderedKeys,
    sanitized.sizes,
    plan.cols,
    plan.rows,
    undefined,
    columnCount,
  )
  return {
    orderedSensors,
    orderedKeys: resolved.visualOrder,
    sizes: sanitized.sizes,
    cols: resolved.cols,
    rows: resolved.rows,
  }
}

export const useIsXl = (): boolean => {
  const [isXl, setIsXl] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1280px)").matches : true,
  )
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1280px)")
    const onChange = (e: MediaQueryListEvent) => setIsXl(e.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])
  return isXl
}

/**
 * Número de columnas del grid según el ancho (xl=1280 → 3, md=768 → 2, resto → 1).
 */
export const useGridColumns = (): number => {
  const compute = (): number => {
    if (typeof window === "undefined") return GRID_COLS
    if (window.matchMedia("(min-width: 1280px)").matches) return 3
    if (window.matchMedia("(min-width: 768px)").matches) return 2
    return 1
  }
  const [columnCount, setColumnCount] = useState<number>(compute)
  useEffect(() => {
    const mqXl = window.matchMedia("(min-width: 1280px)")
    const mqMd = window.matchMedia("(min-width: 768px)")
    const update = () => setColumnCount(mqXl.matches ? 3 : mqMd.matches ? 2 : 1)
    mqXl.addEventListener("change", update)
    mqMd.addEventListener("change", update)
    return () => {
      mqXl.removeEventListener("change", update)
      mqMd.removeEventListener("change", update)
    }
  }, [])
  return columnCount
}

export const useDashboardLayout = (
  sensorIds: string[],
  enabledBySensor: Map<string, string[]>,
  domainOf?: (sensorId: string) => DomainKey | string | null,
  columnCount: number = GRID_COLS,
  storageScope?: string | null,
) => {
  const [persisted, setPersisted] = useState<PersistedLayout>(() => loadLayout(storageScope))
  const [sensorOrder, setSensorOrder] = useState<string[]>(() => loadSensorOrder(storageScope))
  const persistedRef = useRef(persisted)
  const sensorOrderRef = useRef(sensorOrder)
  const enabledRef = useRef(enabledBySensor)
  const sensorIdsRef = useRef(sensorIds)
  const domainOfRef = useRef(domainOf)

  useEffect(() => {
    persistedRef.current = persisted
    sensorOrderRef.current = sensorOrder
    enabledRef.current = enabledBySensor
    sensorIdsRef.current = sensorIds
    domainOfRef.current = domainOf
  }, [persisted, sensorOrder, enabledBySensor, sensorIds, domainOf])

  useEffect(() => {
    try { localStorage.setItem(layoutStorageKey(storageScope), JSON.stringify(persisted)) } catch { /* ignore */ }
  }, [persisted, storageScope])

  useEffect(() => {
    try { localStorage.setItem(sensorOrderStorageKey(storageScope), JSON.stringify(sensorOrder)) } catch { /* ignore */ }
  }, [sensorOrder, storageScope])

  const resolveDomain = useCallback((sensorId: string): DomainKey | string | null => {
    return domainOfRef.current ? domainOfRef.current(sensorId) : null
  }, [])

  const orderedSensors = useMemo(() => {
    const saved = sensorOrder.filter((id) => sensorIds.includes(id))
    const missing = sensorIds.filter((id) => !saved.includes(id))
    return [...saved, ...missing]
  }, [sensorOrder, sensorIds])

  const normalizeState = useCallback((
    prev: PersistedLayout,
    sensOrder: string[],
    enabledMap: Map<string, string[]>,
    priorityKey?: string,
    movedFromRow?: number | null,
  ): PersistedLayout => {
    const plan = buildUnifiedPlan(prev, sensOrder, enabledMap, resolveDomain, columnCount)
    const resolved = resolveUnifiedGrid(
      plan.orderedKeys,
      prev.sizes,
      plan.cols,
      plan.rows,
      priorityKey,
      columnCount,
      movedFromRow,
    )
    return {
      order: { [UNIFIED_ORDER_KEY]: resolved.visualOrder },
      sizes: prev.sizes,
      cols: resolved.cols,
      rows: resolved.rows,
    }
  }, [columnCount, resolveDomain])

  // Re-normalizar automáticamente cuando cambia breakpoint, sensores activos o widgets habilitados
  useEffect(() => {
    if (sensorIds.length === 0) return
    setPersisted((prev) => {
      const next = normalizeState(prev, orderedSensors, enabledBySensor)
      const prevOrder = prev.order[UNIFIED_ORDER_KEY] ?? []
      const nextOrder = next.order[UNIFIED_ORDER_KEY] ?? []
      const orderSame =
        prevOrder.length === nextOrder.length &&
        prevOrder.every((v, i) => v === nextOrder[i]) &&
        Object.keys(prev.order).length === 1
      const colsSame =
        Object.keys(prev.cols).length === Object.keys(next.cols).length &&
        Object.keys(next.cols).every((k) => prev.cols[k] === next.cols[k])
      const rowsSame =
        Object.keys(prev.rows).length === Object.keys(next.rows).length &&
        Object.keys(next.rows).every((k) => prev.rows[k] === next.rows[k])
      if (orderSame && colsSame && rowsSame) return prev
      return next
    })
  }, [sensorIds, orderedSensors, enabledBySensor, columnCount, normalizeState])

  const unifiedOrder = useMemo(() => {
    const enabledKeys = new Set<string>()
    orderedSensors.forEach((sid) => {
      (enabledBySensor.get(sid) ?? []).forEach((wid) => enabledKeys.add(makeItemKey(sid, wid)))
    })
    const saved = persisted.order[UNIFIED_ORDER_KEY]
    if (Array.isArray(saved) && saved.length > 0) {
      const filtered = saved.filter((k) => enabledKeys.has(k))
      const seen = new Set(filtered)
      const missing: string[] = []
      orderedSensors.forEach((sid) => {
        (enabledBySensor.get(sid) ?? []).forEach((wid) => {
          const k = makeItemKey(sid, wid)
          if (!seen.has(k)) missing.push(k)
        })
      })
      return [...filtered, ...missing]
    }
    return buildUnifiedPlan(persisted, orderedSensors, enabledBySensor, resolveDomain, columnCount).orderedKeys
  }, [persisted, orderedSensors, enabledBySensor, resolveDomain, columnCount])

  const simulateUnifiedPlacement = useCallback((
    itemKey: string,
    col: number | null,
    requestedRow: number | null,
  ): { cols: Record<string, number | null>; rows: Record<string, number | null>; targetRow: number | null; targetCol: number | null } => {
    const state = persistedRef.current
    const activeSensors = sensorOrderRef.current.length > 0
      ? [
          ...sensorOrderRef.current.filter((id) => sensorIdsRef.current.includes(id)),
          ...sensorIdsRef.current.filter((id) => !sensorOrderRef.current.includes(id)),
        ]
      : sensorIdsRef.current
    const plan = buildUnifiedPlan(state, activeSensors, enabledRef.current, resolveDomain, columnCount)
    const oldRow = state.rows[itemKey] ?? null
    const span = Math.min(spanOfKey(itemKey, state.sizes), Math.max(1, columnCount))
    const maxStart = Math.max(1, columnCount + 1 - span)
    const c = col != null ? clampNum(col, 1, maxStart) : null
    const tCols = { ...plan.cols }
    const tRows = { ...plan.rows }

    if (c != null) {
      tCols[itemKey] = c
      if (requestedRow != null && Number.isFinite(requestedRow)) {
        tRows[itemKey] = Math.max(0, Math.floor(requestedRow))
      } else {
        delete tRows[itemKey]
      }
    }

    const resolved = resolveUnifiedGrid(
      plan.orderedKeys,
      state.sizes,
      tCols,
      tRows,
      itemKey,
      columnCount,
      oldRow,
    )
    const landed = resolved.pos.get(itemKey)
    return {
      cols: resolved.cols,
      rows: resolved.rows,
      targetRow: landed?.row ?? null,
      targetCol: landed?.col ?? null,
    }
  }, [columnCount, resolveDomain])

  /** Coloca un widget en una celda exacta (col, row) del grid combinado. */
  const placeItem = useCallback((itemKey: string, col: number | null, row: number | null) => {
    setPersisted((prev) => {
      const activeSensors = sensorOrderRef.current.length > 0
        ? [
            ...sensorOrderRef.current.filter((id) => sensorIdsRef.current.includes(id)),
            ...sensorIdsRef.current.filter((id) => !sensorOrderRef.current.includes(id)),
          ]
        : sensorIdsRef.current
      const plan = buildUnifiedPlan(prev, activeSensors, enabledRef.current, resolveDomain, columnCount)
      const cols = { ...plan.cols }
      const rowsMap = { ...plan.rows }
      const oldRow = prev.rows[itemKey] ?? null

      if (col == null) {
        delete cols[itemKey]
        delete rowsMap[itemKey]
      } else {
        const span = Math.min(spanOfKey(itemKey, prev.sizes), Math.max(1, columnCount))
        const maxStart = Math.max(1, columnCount + 1 - span)
        cols[itemKey] = clampNum(col, 1, maxStart)
        if (row == null) {
          delete rowsMap[itemKey]
        } else {
          rowsMap[itemKey] = Math.max(0, Math.floor(row))
        }
      }

      const resolved = resolveUnifiedGrid(
        plan.orderedKeys,
        prev.sizes,
        cols,
        rowsMap,
        itemKey,
        columnCount,
        oldRow,
      )
      return {
        order: { [UNIFIED_ORDER_KEY]: resolved.visualOrder },
        sizes: prev.sizes,
        cols: resolved.cols,
        rows: resolved.rows,
      }
    })
  }, [columnCount, resolveDomain])

  const setSize = useCallback((itemKey: string, span: WidgetSpan) => {
    setPersisted((prev) => {
      const nextCols = { ...prev.cols }
      const cur = nextCols[itemKey]
      const maxStart = maxStartFor(span, columnCount)
      if (cur != null && cur > maxStart) nextCols[itemKey] = maxStart
      const sizes = { ...prev.sizes, [itemKey]: span }
      const activeSensors = sensorOrderRef.current.length > 0
        ? [
            ...sensorOrderRef.current.filter((id) => sensorIdsRef.current.includes(id)),
            ...sensorIdsRef.current.filter((id) => !sensorOrderRef.current.includes(id)),
          ]
        : sensorIdsRef.current
      return normalizeState({ ...prev, sizes, cols: nextCols }, activeSensors, enabledRef.current, itemKey)
    })
  }, [columnCount, normalizeState])

  const setCol = useCallback((itemKey: string, col: number | null) => {
    setPersisted((prev) => {
      const cols = { ...prev.cols }
      const rowsMap = { ...prev.rows }
      if (col == null) {
        delete cols[itemKey]
        delete rowsMap[itemKey]
      } else {
        cols[itemKey] = col
      }
      const activeSensors = sensorOrderRef.current.length > 0
        ? [
            ...sensorOrderRef.current.filter((id) => sensorIdsRef.current.includes(id)),
            ...sensorIdsRef.current.filter((id) => !sensorOrderRef.current.includes(id)),
          ]
        : sensorIdsRef.current
      return normalizeState({ ...prev, cols, rows: rowsMap }, activeSensors, enabledRef.current, itemKey)
    })
  }, [normalizeState])

  /** Paso con flechas ◀ ▶ consciente del tamaño y fila dentro del grid combinado. */
  const stepItem = useCallback((itemKey: string, dir: -1 | 1) => {
    setPersisted((prev) => {
      const activeSensors = sensorOrderRef.current.length > 0
        ? [
            ...sensorOrderRef.current.filter((id) => sensorIdsRef.current.includes(id)),
            ...sensorIdsRef.current.filter((id) => !sensorOrderRef.current.includes(id)),
          ]
        : sensorIdsRef.current
      const plan = buildUnifiedPlan(prev, activeSensors, enabledRef.current, resolveDomain, columnCount)
      if (!plan.orderedKeys.includes(itemKey)) return prev

      const MAX = Math.max(1, columnCount)
      const span = Math.min(spanOfKey(itemKey, prev.sizes), MAX)
      const { pos, rows } = simulateGrid(plan.orderedKeys, prev.sizes, plan.cols, plan.rows, undefined, columnCount)
      const loc = pos.get(itemKey)
      if (!loc) return prev
      const maxRow = rows.length - 1

      const freeStart = (r: number, c: number): boolean => {
        if (r < 0 || r > maxRow || c < 1 || c + span - 1 > MAX) return false
        for (let i = 0; i < span; i++) {
          const occ = rows[r][c + i - 1]
          if (occ !== null && occ !== itemKey) return false
        }
        return true
      }

      const validStarts = (): number[] => {
        const out: number[] = []
        for (let c = 1; c <= MAX + 1 - span; c++) out.push(c)
        return out
      }

      const scanForward = (): { row: number; col: number } | null => {
        for (let r = loc.row; r <= maxRow; r++) {
          const starts = validStarts().filter((c) => r !== loc.row || c > loc.col)
          for (const c of starts) if (freeStart(r, c)) return { row: r, col: c }
        }
        return null
      }

      const scanBackward = (): { row: number; col: number } | null => {
        for (let r = loc.row; r >= 0; r--) {
          const starts = validStarts().filter((c) => r !== loc.row || c < loc.col).reverse()
          for (const c of starts) if (freeStart(r, c)) return { row: r, col: c }
        }
        return null
      }

      const target = dir === 1 ? scanForward() : scanBackward()
      if (target) {
        const cols = { ...plan.cols, [itemKey]: target.col }
        const rowsMap = { ...plan.rows, [itemKey]: target.row }
        const resolved = resolveUnifiedGrid(plan.orderedKeys, prev.sizes, cols, rowsMap, itemKey, columnCount, loc.row)
        return {
          order: { [UNIFIED_ORDER_KEY]: resolved.visualOrder },
          sizes: prev.sizes,
          cols: resolved.cols,
          rows: resolved.rows,
        }
      }

      const visual = [...pos.entries()]
        .map(([id, p]) => ({ id, ...p }))
        .sort((a, b) => a.row - b.row || a.col - b.col)
        .map((c) => c.id)
      const neighbor = visual[visual.indexOf(itemKey) + dir]
      if (!neighbor) return prev

      const nextOrder = [...plan.orderedKeys]
      const ai = nextOrder.indexOf(itemKey)
      const bi = nextOrder.indexOf(neighbor)
      nextOrder[ai] = neighbor
      nextOrder[bi] = itemKey

      const cols = { ...plan.cols }
      const rowsMap = { ...plan.rows }
      const nLoc = pos.get(neighbor)
      if (nLoc) {
        cols[itemKey] = nLoc.col
        rowsMap[itemKey] = nLoc.row
        cols[neighbor] = loc.col
        rowsMap[neighbor] = loc.row
      }

      const resolved = resolveUnifiedGrid(nextOrder, prev.sizes, cols, rowsMap, itemKey, columnCount, loc.row)
      return {
        order: { [UNIFIED_ORDER_KEY]: resolved.visualOrder },
        sizes: prev.sizes,
        cols: resolved.cols,
        rows: resolved.rows,
      }
    })
  }, [columnCount, resolveDomain])

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(layoutStorageKey(storageScope))
      localStorage.removeItem(sensorOrderStorageKey(storageScope))
    } catch { /* ignore */ }
    setSensorOrder([])
    setPersisted(() => {
      const empty: PersistedLayout = { order: {}, sizes: {}, cols: {}, rows: {} }
      return normalizeState(empty, sensorIdsRef.current, enabledRef.current)
    })
  }, [storageScope, normalizeState])

  /**
   * Hidrata el layout desde el servidor y resuelve el grid unificado de inmediato
   * incluso cuando el dashboard recién creado viene con `order: {}`.
   */
  const hydrate = useCallback((
    input: HydrateLayoutInput,
    overrideSensors?: string[],
    overrideEnabled?: Map<string, string[]>,
  ) => {
    const sanitized = sanitizeLayout({
      order: input.order ?? {},
      sizes: (input.sizes ?? {}) as Record<string, WidgetSpan>,
      cols: input.cols ?? {},
      rows: input.rows ?? {},
    })
    const cleanSensorOrder = Array.isArray(input.sensorOrder)
      ? input.sensorOrder.filter((id) => typeof id === "string")
      : []
    setSensorOrder(cleanSensorOrder)

    const baseSensors = overrideSensors ?? sensorIdsRef.current
    const savedSens = cleanSensorOrder.filter((id) => baseSensors.includes(id))
    const fullSensors = [...savedSens, ...baseSensors.filter((id) => !savedSens.includes(id))]
    const enabledMap = overrideEnabled ?? enabledRef.current

    setPersisted(normalizeState(sanitized, fullSensors, enabledMap))
  }, [normalizeState])

  return {
    orderedSensors,
    unifiedOrder,
    placeItem,
    setSize,
    setCol,
    stepItem,
    simulateUnifiedPlacement,
    hydrate,
    persisted,
    sensorOrderState: sensorOrder,
    sizes: persisted.sizes,
    cols: persisted.cols,
    rows: persisted.rows,
    reset,
  }
}
