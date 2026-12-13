import { useCallback, useEffect, useMemo, useState } from "react"
import { useParams } from "react-router-dom"
import axios from "axios"
import { Eye, Lock, LayoutDashboard } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SensorSocketProvider } from "@/Dashboard/contexts/SensorSocketProvider"
import { SensorRuntimeHost } from "@/Dashboard/components/SensorRuntimeHost"
import { WidgetGridContainer } from "@/Dashboard/components/WidgetGridContainer"
import { SensorControlBar, UnifiedWidgetCard } from "@/Dashboard/widgets/UnifiedWidgetCard"
import { SharedAppearanceMenu } from "@/Dashboard/components/SharedAppearanceMenu"
import { DashboardThemeProvider } from "@/Dashboard/components/DashboardThemeProvider"
import { useSharedAppearance } from "@/Dashboard/hooks/useSharedAppearance"
import { appearanceToCssVars } from "@/types/shared-appearance"
import {
  ALL_WIDGET_IDS_BY_DOMAIN,
  defaultWidgetIdsForDomain,
  type DashboardSensorItem,
} from "@/Dashboard/widgets/widgetDefs"
import {
  computeUnifiedLayout,
  splitItemKey,
  UNIFIED_ORDER_KEY,
  useGridColumns,
} from "@/Dashboard/hooks/useDashboardLayout"
import type { SharedPayload } from "@/api/shared"
import { apiShared } from "@/api/shared"

const LIMITS_KEY = (sensorId: string): string => `dataiot:limits:${sensorId}`
const noop = () => {}

export const SharedDashboardPage = () => {
  const { token } = useParams<{ token: string }>()
  const [payload, setPayload] = useState<SharedPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [needsPassword, setNeedsPassword] = useState(false)
  const [password, setPassword] = useState("")
  const [unlocking, setUnlocking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [shareToken, setShareToken] = useState<string | null>(null)
  const columns = useGridColumns()

  const {
    appearance,
    saving: appearanceSaving,
    error: appearanceError,
    applyRemote: applyAppearance,
    load: loadAppearance,
    save: saveAppearance,
    reset: resetAppearance,
    clearError: clearAppearanceError,
  } = useSharedAppearance(token, shareToken)
  const themeStyle = useMemo(() => appearanceToCssVars(appearance), [appearance])

  const applyPayload = useCallback((data: SharedPayload) => {
    try {
      Object.entries(data.limits ?? {}).forEach(([sensorId, limits]) => {
        localStorage.setItem(LIMITS_KEY(sensorId), JSON.stringify(limits))
      })
    } catch { /* ignore */ }
    if (data.shareToken) {
      setShareToken(data.shareToken)
    }
    applyAppearance(data.appearance ?? null)
    setPayload(data)
    setNeedsPassword(false)
    setError(null)
    setReady(true)
  }, [applyAppearance])

  useEffect(() => {
    if (!token) {
      setLoading(false)
      setError("Enlace inválido")
      return
    }
    let cancelled = false
    setLoading(true)
    apiShared
      .get(token)
      .then((data) => {
        if (!cancelled) {
          applyPayload(data)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoading(false)
        if (axios.isAxiosError(err) && err.response?.status === 401 && err.response.data?.protected) {
          void loadAppearance()
          setNeedsPassword(true)
          setError(null)
        } else if (axios.isAxiosError(err) && err.response?.status === 401) {
          setError("Este enlace es inválido o fue revocado")
        } else if (axios.isAxiosError(err) && err.response?.status === 410) {
          setError("El dashboard de este enlace ya no existe")
        } else if (axios.isAxiosError(err) && err.response?.status === 403) {
          setError("El propietario de este enlace no está activo")
        } else {
          setError("No se pudo cargar el dashboard. Revisa tu conexión.")
        }
      })
    return () => {
      cancelled = true
    }
  }, [token, applyPayload, loadAppearance])

  const handleUnlock = async () => {
    if (!token || !password) return
    setUnlocking(true)
    setError(null)
    try {
      const data = await apiShared.unlock(token, password)
      applyPayload(data)
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        setError("Clave incorrecta")
      } else {
        setError("No se pudo desbloquear el enlace")
      }
    } finally {
      setUnlocking(false)
    }
  }

  const sensors = useMemo<DashboardSensorItem[]>(
    () => (payload?.sensors ?? []) as DashboardSensorItem[],
    [payload],
  )
  const sensorById = useMemo(() => new Map(sensors.map((s) => [s.id, s])), [sensors])
  const allSensorIds = useMemo(() => sensors.map((s) => s.id), [sensors])
  const shareAuth = useMemo(
    () => (token ? { token, shareToken } : null),
    [token, shareToken],
  )
  const hasActuators = useMemo(() => sensors.some((s) => s.domain === "actuator"), [sensors])

  const widgetConfig = useMemo(() => {
    const map = new Map<string, Set<string>>()
    const remoteWc = payload?.widgetConfig ?? {}
    sensors.forEach((s) => {
      const ids = Object.prototype.hasOwnProperty.call(remoteWc, s.id)
        ? (remoteWc[s.id] ?? [])
        : defaultWidgetIdsForDomain(s.domain)
      map.set(s.id, new Set(ids))
    })
    return map
  }, [sensors, payload])

  const enabledBySensor = useMemo(() => {
    const map = new Map<string, string[]>()
    sensors.forEach((s) => {
      const allIds = ALL_WIDGET_IDS_BY_DOMAIN[s.domain] ?? []
      const enabled = widgetConfig.get(s.id) ?? new Set<string>()
      map.set(s.id, allIds.filter((id) => enabled.has(id)))
    })
    return map
  }, [sensors, widgetConfig])

  const resolvedLayout = useMemo(
    () => computeUnifiedLayout(payload?.layout, sensors, enabledBySensor, columns, payload?.sensorOrder),
    [payload, sensors, enabledBySensor, columns],
  )

  const orderedSensors = useMemo(
    () => resolvedLayout.orderedSensors
      .map((id) => sensorById.get(id))
      .filter((s): s is DashboardSensorItem => Boolean(s)),
    [resolvedLayout.orderedSensors, sensorById],
  )

  if (loading) {
    return (
      <div
        style={themeStyle}
        className="min-h-screen flex items-center justify-center bg-[var(--shared-bg)]"
      >
        <div className="flex items-center gap-3 text-[var(--shared-muted)]">
          {appearance.logo ? (
            <img
              src={appearance.logo}
              alt="Logo"
              className="h-9 w-auto max-w-[150px] object-contain"
            />
          ) : (
            <LayoutDashboard size={22} className="text-[var(--shared-accent-text)]" />
          )}
          <p className="text-sm">Cargando dashboard compartido…</p>
        </div>
      </div>
    )
  }

  if (needsPassword && !payload) {
    return (
      <div
        style={themeStyle}
        className="min-h-screen flex items-center justify-center bg-[var(--shared-bg)] px-4"
      >
        <div className="w-full max-w-sm rounded-[12px] border border-[var(--widget-border)] bg-[var(--shared-surface)] p-6 space-y-4 text-[var(--widget-text)]">
          <div className="flex items-center gap-2">
            {appearance.logo ? (
              <img
                src={appearance.logo}
                alt="Logo"
                className="h-9 w-auto max-w-[150px] object-contain"
              />
            ) : (
              <Lock size={18} className="text-[var(--shared-accent-text)]" />
            )}
            <h1 className="text-base font-semibold text-[var(--widget-text)]">Enlace protegido</h1>
          </div>
          <p className="text-xs text-[var(--widget-muted)]">Este dashboard requiere clave para verlo.</p>
          <div className="space-y-1.5">
            <Label htmlFor="shared-password">Clave</Label>
            <Input
              id="shared-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleUnlock()
              }}
            />
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <Button
            onClick={handleUnlock}
            disabled={unlocking || !password}
            size="sm"
            className="w-full bg-[var(--shared-accent)] text-[var(--shared-on-accent)] hover:bg-[var(--shared-accent-strong)]"
          >
            {unlocking ? "Verificando…" : "Ver dashboard"}
          </Button>
        </div>
      </div>
    )
  }

  if (!payload || !ready) {
    return (
      <div
        style={themeStyle}
        className="min-h-screen flex items-center justify-center bg-[var(--shared-bg)] px-4"
      >
        <div className="max-w-sm rounded-[12px] border border-[var(--widget-border)] bg-[var(--shared-surface)] p-6 text-center">
          <h1 className="text-base font-semibold text-[var(--widget-text)]">No disponible</h1>
          <p className="mt-2 text-xs text-[var(--widget-muted)]">{error ?? "Este enlace no es válido."}</p>
        </div>
      </div>
    )
  }

  return (
    <SensorSocketProvider sensorIds={allSensorIds} shareAuth={shareAuth}>
      <DashboardThemeProvider appearance={appearance}>
        <div style={themeStyle} className="min-h-screen bg-[var(--shared-bg)]">
        <div className="w-full max-w-[1400px] mx-auto px-2 py-6 min-w-0 space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            {appearance.logo ? (
              <img
                src={appearance.logo}
                alt="Logo del dashboard"
                className="h-10 w-auto max-w-[170px] object-contain"
              />
            ) : (
              <Eye size={22} className="text-[var(--shared-accent-text)]" />
            )}
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.3em] text-[var(--shared-muted)]">
                {hasActuators ? "Dashboard compartido · control habilitado" : "Dashboard compartido · solo lectura"}
              </p>
              <h1 className="text-xl font-semibold text-[var(--shared-text)]">{payload.name}</h1>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <span className="hidden sm:inline-flex items-center rounded-full bg-[var(--shared-accent-soft)] px-3 py-1 text-[11px] font-medium text-[var(--shared-accent-text)]">
                En vivo
              </span>
              <SharedAppearanceMenu
                appearance={appearance}
                saving={appearanceSaving}
                error={appearanceError}
                onSave={saveAppearance}
                onReset={resetAppearance}
                onClearError={clearAppearanceError}
              />
            </div>
          </div>

          {sensors.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[var(--widget-border)] bg-[var(--shared-surface)] p-8 text-center text-sm text-[var(--widget-muted)]">
              Este dashboard no tiene sensores visibles.
            </div>
          ) : (
            <SensorRuntimeHost sensors={orderedSensors}>
              <SensorControlBar
                sensors={orderedSensors}
                widgetConfig={widgetConfig}
                readOnly
                onToggleWidget={noop}
                onRestoreSensor={noop}
              />

              {resolvedLayout.orderedKeys.length === 0 ? (
                <div className="rounded-[12px] border border-dashed border-[var(--widget-border)] bg-[var(--shared-surface)] p-8 text-center text-sm text-[var(--widget-muted)]">
                  Este dashboard no tiene widgets visibles.
                </div>
              ) : (
                <WidgetGridContainer
                  gridId={UNIFIED_ORDER_KEY}
                  editing={false}
                  columnCount={columns}
                  items={resolvedLayout.orderedKeys}
                  sizes={resolvedLayout.sizes}
                  cols={resolvedLayout.cols}
                  rowsMap={resolvedLayout.rows}
                  drag={null}
                  cellTarget={null}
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
                        editing={false}
                        columnCount={columns}
                        sizes={resolvedLayout.sizes}
                        cols={resolvedLayout.cols}
                        isDragging={false}
                        onSizeChange={noop}
                        onSetCol={noop}
                        onStepItem={noop}
                        onPointerDown={noop}
                      />
                    )
                  }}
                />
              )}
            </SensorRuntimeHost>
          )}

          <p className="text-center text-[11px] text-[var(--shared-muted)]">
            {hasActuators ? "Vista pública interactiva · DataIoT" : "Vista pública de solo lectura · DataIoT"}
          </p>
        </div>
      </div>
      </DashboardThemeProvider>
    </SensorSocketProvider>
  )
}
