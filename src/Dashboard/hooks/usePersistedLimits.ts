/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from "react"

export interface TempLimits {
  min: number
  max: number
  low: number
  high: number
}

export const DEFAULT_LIMITS: TempLimits = { min: 0, max: 100, low: 2, high: 6 }

const storageKey = (sensorId: string) => `dataiot:limits:${sensorId}`

const clampLimits = (v: TempLimits): TempLimits => {
  const { min } = v
  let { max, low, high } = v
  if (max <= min) max = min + 1
  low = Math.max(min, Math.min(low, max))
  high = Math.max(min, Math.min(high, max))
  if (low >= high) {
    const mid = (low + high) / 2
    low = Math.max(min, mid - 0.5)
    high = Math.min(max, mid + 0.5)
    if (low >= high) { low = min; high = max }
  }
  return { min, max, low, high }
}

export const usePersistedLimits = (sensorId: string | null) => {
  const [limits, setLimits] = useState<TempLimits>(() => {
    if (!sensorId) return DEFAULT_LIMITS
    try {
      const raw = localStorage.getItem(storageKey(sensorId))
      if (raw) return clampLimits({ ...DEFAULT_LIMITS, ...JSON.parse(raw) })
    } catch { /* ignore */ }
    return DEFAULT_LIMITS
  })

  useEffect(() => {
    if (!sensorId) return
    try {
      const raw = localStorage.getItem(storageKey(sensorId))
      if (raw) setLimits(clampLimits({ ...DEFAULT_LIMITS, ...JSON.parse(raw) as TempLimits }))
      else setLimits(DEFAULT_LIMITS)
    } catch { setLimits(DEFAULT_LIMITS) }
  }, [sensorId])

  useEffect(() => {
    if (!sensorId) return
    try {
      localStorage.setItem(storageKey(sensorId), JSON.stringify(limits))
      // Aviso para el sync con servidor (DashboardView): los límites viven aquí
      window.dispatchEvent(new CustomEvent("dataiot:limits-changed", { detail: sensorId }))
    } catch { /* ignore */ }
  }, [sensorId, limits])

  const update = useCallback((patch: Partial<TempLimits>) => {
    setLimits((prev) => clampLimits({ ...prev, ...patch }))
  }, [])

  const reset = useCallback(() => setLimits(DEFAULT_LIMITS), [])

  return { limits, setLimits: update, reset, setAll: setLimits }
}
