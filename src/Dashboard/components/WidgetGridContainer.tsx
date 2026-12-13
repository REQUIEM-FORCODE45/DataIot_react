import type { CSSProperties, ReactNode } from "react"
import { getSpanClass, spanOfKey, UNIFIED_ORDER_KEY, type WidgetSpan } from "../hooks/useDashboardLayout"

export interface DragPayload {
  itemKey: string
  span: WidgetSpan
  title?: string
}

export interface CellTarget {
  index: number
  col: number | null
  row: number | null
}

export interface GridPreviewPositions {
  cols: Record<string, number | null>
  rows: Record<string, number | null>
  targetRow: number | null
  targetCol: number | null
}

interface WidgetGridContainerProps {
  gridId?: string
  editing: boolean
  columnCount: number
  items: string[]
  sizes: Record<string, WidgetSpan>
  cols: Record<string, number | null>
  rowsMap: Record<string, number | null>
  drag: DragPayload | null
  cellTarget: CellTarget | null
  previewPositions?: GridPreviewPositions | null
  renderItem: (itemKey: string) => ReactNode
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))
const SPAN_LABEL: Record<number, string> = { 1: "S", 2: "M", 3: "L" }

export const WidgetGridContainer = ({
  gridId = UNIFIED_ORDER_KEY,
  editing,
  columnCount,
  items,
  sizes,
  cols,
  rowsMap,
  drag,
  cellTarget,
  previewPositions = null,
  renderItem,
}: WidgetGridContainerProps) => {
  const draggingHere = drag != null && editing
  const multi = columnCount > 1

  const activeCols = draggingHere && previewPositions ? previewPositions.cols : cols
  const activeRows = draggingHere && previewPositions ? previewPositions.rows : rowsMap

  const targetSpan = Math.min(drag?.span ?? 1, columnCount)
  const hasPreviewTarget =
    draggingHere &&
    previewPositions != null &&
    previewPositions.targetCol != null &&
    previewPositions.targetRow != null

  // Fila más baja ocupada para anclar la zona final debajo de todo el grid
  let maxRowUsed = -1
  items.forEach((key) => {
    const r = activeRows[key]
    if (r != null && r > maxRowUsed) maxRowUsed = r
  })
  const endzoneStyle: CSSProperties | undefined =
    maxRowUsed >= 0 ? { gridRowStart: maxRowUsed + 2 } : undefined

  return (
    <div
      data-grid-sensor={gridId}
      className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch rounded-[12px] transition-all ${
        draggingHere && !hasPreviewTarget ? "outline-2 outline-dashed outline-[var(--widget-accent)]" : ""
      }`}
    >
      {items.map((key, i) => {
        const col = activeCols[key] ?? null
        const row = activeRows[key] ?? null
        const resolvedSpan = spanOfKey(key, sizes)
        const span = Math.min(resolvedSpan, columnCount)
        const clampedCol = col != null ? clamp(col, 1, Math.max(1, columnCount + 1 - span)) : null
        const pinnedStyle: CSSProperties | undefined = multi
          ? clampedCol != null
            ? {
                gridColumn: `${clampedCol} / span ${span}`,
                ...(row != null ? { gridRowStart: row + 1 } : null),
              }
            : undefined
          : row != null
            ? { gridRowStart: row + 1 }
            : undefined

        const source = draggingHere && drag?.itemKey === key

        if (source) {
          const dispRow = hasPreviewTarget ? previewPositions!.targetRow : row
          const dispCol = hasPreviewTarget ? previewPositions!.targetCol : clampedCol
          return (
            <div
              key={key}
              data-grid-index={i}
              data-grid-widget={key}
              aria-hidden
              className={`pointer-events-none relative min-w-0 rounded-[12px] border-2 border-dashed border-[var(--widget-accent)] bg-[var(--widget-accent-soft)] min-h-[150px] flex items-center justify-center transition-all ${getSpanClass(key, sizes)}`}
              style={pinnedStyle}
            >
              <span className="rounded-md bg-[var(--widget-accent)] px-2 py-1 text-[10px] font-bold text-[var(--widget-on-accent)] shadow-sm">
                {dispRow != null && dispCol != null
                  ? `Soltar aquí · f${dispRow} c${dispCol} (${SPAN_LABEL[targetSpan] ?? targetSpan})`
                  : `Soltar aquí (${SPAN_LABEL[targetSpan] ?? targetSpan})`}
              </span>
            </div>
          )
        }

        return (
          <div
            key={key}
            data-grid-index={i}
            data-grid-widget={key}
            className={`relative min-w-0 transition-transform ${getSpanClass(key, sizes)}`}
            style={pinnedStyle}
          >
            {editing && multi && row != null && clampedCol != null && (
              <span className="pointer-events-none absolute -top-2 -left-2 z-20 rounded bg-[var(--widget-accent)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--widget-on-accent)]">
                {`f${row} c${clampedCol}`}
              </span>
            )}
            <div className="h-full min-w-0">
              {renderItem(key)}
            </div>
          </div>
        )
      })}

      {draggingHere && items.length > 0 && (
        <div
          data-grid-endzone="true"
          style={endzoneStyle}
          className={`col-span-full rounded-[12px] border border-dashed px-4 py-2.5 text-center text-[11px] transition-colors ${
            cellTarget != null && cellTarget.row != null && cellTarget.row > maxRowUsed
              ? "border-[var(--widget-accent)] bg-[var(--widget-accent-soft)] text-[var(--widget-accent)] font-medium"
              : "border-[var(--widget-border)] bg-[var(--widget-surface-alt)] text-[var(--widget-muted)]"
          }`}
        >
          Suelta aquí para colocar en nueva fila al final
        </div>
      )}
    </div>
  )
}
