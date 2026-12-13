import { useCallback, useEffect, useState } from "react"
import axios from "axios"
import { apiShared } from "@/api/shared"
import {
  normalizeAppearance,
  readAppearanceCache,
  writeAppearanceCache,
  type SharedAppearance,
} from "@/types/shared-appearance"

const errorMessage = (err: unknown, fallback: string): string => {
  if (axios.isAxiosError(err)) {
    const msg = err.response?.data?.msg ?? err.response?.data?.message
    if (typeof msg === "string" && msg.trim()) return msg
  }
  return fallback
}

/**
 * Estado de la apariencia de un enlace compartido.
 *
 * - La fuente de verdad es el servidor; la caché local solo evita el
 *   parpadeo inicial (y sirve de respaldo si el GET falla).
 * - Cualquier visitante puede guardar o restablecer (el backend lo permite).
 * - En enlaces con clave, guardar requiere haberlos desbloqueado.
 */
export const useSharedAppearance = (token?: string | null, shareToken?: string | null) => {
  const [appearance, setAppearance] = useState<SharedAppearance>(() =>
    readAppearanceCache(token)
  )
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Si se navega a otro token sin desmontar la página, no arrastrar el tema
  // del enlace anterior.
  useEffect(() => {
    setAppearance(readAppearanceCache(token))
    setError(null)
  }, [token])

  const applyRemote = useCallback(
    (remote?: Partial<SharedAppearance> | null): SharedAppearance => {
      const normalized = normalizeAppearance(remote)
      setAppearance(normalized)
      writeAppearanceCache(token, normalized)
      return normalized
    },
    [token]
  )

  /**
   * Carga la apariencia cuando el payload principal no la trae: enlaces con
   * clave (el GET del dashboard responde 401 hasta desbloquear). Así el logo
   * no se descarga dos veces en visitas normales.
   */
  const load = useCallback(async (): Promise<void> => {
    if (!token) return
    setLoading(true)
    try {
      const res = await apiShared.getAppearance(token)
      applyRemote(res.appearance)
    } catch {
      /* sin red o enlace inválido: seguimos con caché/defaults */
    } finally {
      setLoading(false)
    }
  }, [token, applyRemote])

  const save = useCallback(
    async (next: SharedAppearance): Promise<boolean> => {
      if (!token) return false
      setSaving(true)
      setError(null)
      try {
        const res = await apiShared.updateAppearance(token, normalizeAppearance(next), shareToken)
        applyRemote(res.appearance)
        return true
      } catch (err: unknown) {
        setError(errorMessage(err, "No se pudo guardar la apariencia del enlace."))
        return false
      } finally {
        setSaving(false)
      }
    },
    [token, shareToken, applyRemote]
  )

  const reset = useCallback(async (): Promise<boolean> => {
    if (!token) return false
    setSaving(true)
    setError(null)
    try {
      await apiShared.resetAppearance(token, shareToken)
      applyRemote(null)
      return true
    } catch (err: unknown) {
      setError(errorMessage(err, "No se pudo restablecer la apariencia del enlace."))
      return false
    } finally {
      setSaving(false)
    }
  }, [token, shareToken, applyRemote])

  const clearError = useCallback(() => setError(null), [])

  return { appearance, loading, saving, error, applyRemote, load, save, reset, clearError }
}
