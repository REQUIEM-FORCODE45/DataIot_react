interface ThermalExcursionProps {
  seconds: number
  isActive: boolean
  thresholdTemp?: number
}

const formatTime = (totalSeconds: number) => {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  return `${String(h).padStart(2, "0")}h:${String(m).padStart(2, "0")}m:${String(s).padStart(2, "0")}s`
}

export const ThermalExcursion = ({ seconds, isActive, thresholdTemp = 5 }: ThermalExcursionProps) => {
  return (
    <div
      className={`h-full rounded-[12px] border p-4 flex flex-col justify-center gap-2 transition-colors ${
        isActive
          ? "border-[var(--state-danger-border)] bg-[var(--state-danger-soft)]"
          : "border-[var(--widget-border)] bg-[var(--widget-surface)]"
      }`}
    >
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--widget-muted)]">Excursión Térmica</p>
      <p className="text-[11px] text-[var(--widget-muted)]">
        Tiempo continuo fuera de rango &gt; {thresholdTemp}°C
      </p>
      <p
        className={`font-mono text-2xl font-bold tracking-wider ${
          isActive ? "text-[var(--state-danger)]" : "text-[var(--widget-text)]"
        }`}
      >
        {formatTime(seconds)}
      </p>
      {isActive && (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--state-danger)]">
          <span className="w-2 h-2 rounded-full bg-[var(--state-danger)] animate-pulse" />
          FUERA DE RANGO
        </span>
      )}
    </div>
  )
}
