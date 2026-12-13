import type { PointerEvent as ReactPointerEvent, ReactNode } from "react"
import { GripVertical, ChevronLeft, ChevronRight, ArrowLeftRight, RotateCcw } from "lucide-react"
import type { WidgetSpan } from "../hooks/useDashboardLayout"
import { useDashboardTheme } from "../contexts/DashboardThemeContext"

interface WidgetCardProps {
  id: string
  title: string
  subtitle?: string
  editing: boolean
  span: WidgetSpan
  onSizeChange: (span: WidgetSpan) => void
  /** Arrastre por Pointer Events (no nativo): se dispara en el encabezado. */
  onPointerDown?: (e: ReactPointerEvent<HTMLElement>) => void
  onMoveLeft?: () => void
  onMoveRight?: () => void
  isDragging: boolean
  colStart: number | null
  canPin?: boolean
  onSwapLeft?: () => void
  onSwapRight?: () => void
  onColAuto?: () => void
  children: ReactNode
}

const SPANS: WidgetSpan[] = [1, 2, 3]

const SPAN_LABEL: Record<WidgetSpan, string> = { 1: "S", 2: "M", 3: "L" }

export const WidgetCard = ({
  id,
  title,
  subtitle,
  editing,
  span,
  onSizeChange,
  onPointerDown,
  onMoveLeft,
  onMoveRight,
  isDragging,
  colStart,
  canPin = true,
  onSwapLeft,
  onSwapRight,
  onColAuto,
  children,
}: WidgetCardProps) => {
  const palette = useDashboardTheme()

  return (
    <div
      data-widget-card={id}
      style={{ colorScheme: palette.isDark ? "dark" : "light" }}
      className={`relative rounded-[12px] border bg-[var(--widget-surface)] shadow-sm transition-all min-w-0 flex flex-col h-full ${
        isDragging ? "border-[var(--widget-accent)] ring-2 ring-[var(--widget-accent-soft)] opacity-60" : "border-[var(--widget-border)]"
      }`}
    >
      <div
        data-drag-handle={id}
        onPointerDown={editing ? onPointerDown : undefined}
        className={`flex items-center gap-2 px-3 py-2 border-b border-[var(--widget-border-soft)] rounded-t-[12px] touch-none ${
          editing ? "cursor-grab active:cursor-grabbing hover:bg-[var(--widget-surface-alt)]" : ""
        }`}
        title={editing ? "Arrastra desde aquí a la celda que quieras" : undefined}
      >
        {editing && (
          <span className="text-[var(--widget-subtle)]">
            <GripVertical size={16} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[var(--widget-text)]">{title}</p>
          {subtitle && <p className="truncate text-[11px] text-[var(--widget-subtle)]">{subtitle}</p>}
        </div>
        {editing && (
          <div className="flex items-center gap-1">
            {canPin && (
              <>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onMoveLeft}
                  title="Mover a la celda anterior (respeta la fila)"
                  className="rounded p-1 text-[var(--widget-muted)] hover:bg-[var(--widget-surface-alt)] hover:text-[var(--widget-accent)]"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onMoveRight}
                  title="Mover a la celda siguiente (respeta la fila)"
                  className="rounded p-1 text-[var(--widget-muted)] hover:bg-[var(--widget-surface-alt)] hover:text-[var(--widget-accent)]"
                >
                  <ChevronRight size={14} />
                </button>
              </>
            )}
            {SPANS.map((s) => (
              <button
                key={s}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onSizeChange(s)}
                title={`Ancho ${s} de 3 columnas`}
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  span === s ? "bg-[var(--widget-accent)] text-[var(--widget-on-accent)]" : "bg-[var(--widget-surface-alt)] text-[var(--widget-muted)] hover:bg-[var(--widget-accent-soft)]"
                }`}
              >
                {SPAN_LABEL[s]}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="@container p-3 min-w-0 flex-1 flex flex-col overflow-hidden [&>*]:min-w-0 [&>*]:max-w-full [&>*]:flex-1">
        {children}
      </div>
      {editing && canPin && onSwapLeft && onSwapRight && onColAuto && (
        <div className="flex items-center gap-1 px-3 py-1.5 border-t border-[var(--widget-border-soft)] text-[10px] text-[var(--widget-muted)]">
          <ArrowLeftRight size={12} />
          <span className="font-medium">{colStart != null ? `Col ${colStart}` : "Col auto"}</span>
          <span className="flex-1" />
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onSwapLeft} title="Mover a la celda anterior (respeta la fila)" className="rounded px-1.5 py-0.5 hover:bg-[var(--widget-surface-alt)] hover:text-[var(--widget-accent)]">◀</button>
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onSwapRight} title="Mover a la celda siguiente (respeta la fila)" className="rounded px-1.5 py-0.5 hover:bg-[var(--widget-surface-alt)] hover:text-[var(--widget-accent)]">▶</button>
          {colStart != null && (
            <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onColAuto} title="Volver a posición automática" className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 hover:bg-[var(--widget-surface-alt)] hover:text-[var(--widget-accent)]">
              <RotateCcw size={11} /> auto
            </button>
          )}
        </div>
      )}
    </div>
  )
}
