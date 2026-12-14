import { useEffect, useMemo, useRef, useState } from "react"
import { Cpu, Leaf, Search, SlidersHorizontal, Thermometer, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { apiEntidades } from "@/api/Sedes"
import { usePermissions } from "@/hooks/usePermissions"
import type { Entidad } from "@/types/entidad"
import {
  classifyModuleDomain,
  getModuleId,
  getModuleLabel,
  type DashboardSensorItem,
  type DomainKey,
} from "../widgets/widgetDefs"

interface DashboardSensorsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentSensors: DashboardSensorItem[]
  onSave: (nextSensors: DashboardSensorItem[]) => void
}

const DOMAIN_META: Record<DomainKey, { icon: typeof Thermometer; color: string; label: string }> = {
  temp: { icon: Thermometer, color: "text-[#00554f]", label: "Temperatura" },
  ambiente: { icon: Leaf, color: "text-emerald-600", label: "Ambiente" },
  energy: { icon: Zap, color: "text-amber-600", label: "Energía" },
  actuator: { icon: SlidersHorizontal, color: "text-indigo-600", label: "Actuadores" },
}

const DashboardSensorsDialogBody = ({
  onOpenChange,
  currentSensors,
  onSave,
}: Omit<DashboardSensorsDialogProps, "open">) => {
  const { filterEntitiesByAccess } = usePermissions()
  const filterRef = useRef(filterEntitiesByAccess)
  useEffect(() => {
    filterRef.current = filterEntitiesByAccess
  }, [filterEntitiesByAccess])

  const [entities, setEntities] = useState<Entidad[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedEntityId, setSelectedEntityId] = useState<string>("")
  const [search, setSearch] = useState("")
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(currentSensors.map((s) => s.id))
  )

  useEffect(() => {
    let cancelled = false
    apiEntidades
      .getAll()
      .then((data) => {
        if (cancelled) return
        const filtered = filterRef.current(data)
        setEntities(filtered)
        if (filtered.length > 0) {
          setSelectedEntityId((prev) =>
            prev && filtered.some((e) => e._id === prev) ? prev : filtered[0]._id
          )
        }
      })
      .catch(() => {
        if (!cancelled) setError("No se pudieron cargar los sensores y actuadores disponibles.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const allCatalogModules = useMemo(() => {
    const map = new Map<string, DashboardSensorItem>()
    entities.forEach((entity) => {
      entity.sedes?.forEach((sede) => {
        sede.areas?.forEach((area) => {
          area.modulos?.forEach((modulo, idx) => {
            const id = getModuleId(modulo, `${sede._id ?? sede.name}-${area._id ?? area.name}-${idx}`)
            if (!id || map.has(id)) return
            const domain = classifyModuleDomain(id, modulo)
            map.set(id, {
              id,
              label: getModuleLabel(modulo, id),
              domain,
              areaName: area.name,
              sedeName: sede.name,
              ...(domain === "actuator" && modulo.actuator ? { actuatorConfig: modulo.actuator } : {}),
            })
          })
        })
      })
    })
    return map
  }, [entities])

  const selectedEntity = useMemo(
    () => entities.find((e) => e._id === selectedEntityId) ?? null,
    [entities, selectedEntityId]
  )

  const groupedByArea = useMemo(() => {
    if (!selectedEntity) return []
    const q = search.trim().toLowerCase()
    const groups: Array<{
      groupId: string
      areaName: string
      sedeName: string
      modules: DashboardSensorItem[]
    }> = []

    selectedEntity.sedes?.forEach((sede) => {
      sede.areas?.forEach((area) => {
        const modules: DashboardSensorItem[] = []
        area.modulos?.forEach((modulo, idx) => {
          const id = getModuleId(modulo, `${sede._id ?? sede.name}-${area._id ?? area.name}-${idx}`)
          if (!id) return
          const domain = classifyModuleDomain(id, modulo)
          const label = getModuleLabel(modulo, id)
          const matchesQuery =
            !q ||
            id.toLowerCase().includes(q) ||
            label.toLowerCase().includes(q) ||
            area.name.toLowerCase().includes(q) ||
            sede.name.toLowerCase().includes(q)
          if (!matchesQuery) return
          modules.push({
            id,
            label,
            domain,
            areaName: area.name,
            sedeName: sede.name,
            ...(domain === "actuator" && modulo.actuator ? { actuatorConfig: modulo.actuator } : {}),
          })
        })
        if (modules.length > 0) {
          groups.push({
            groupId: `${sede._id ?? sede.name}-${area._id ?? area.name}`,
            areaName: area.name,
            sedeName: sede.name,
            modules,
          })
        }
      })
    })
    return groups
  }, [selectedEntity, search])

  const orphanCurrentSensors = useMemo(
    () => currentSensors.filter((s) => !allCatalogModules.has(s.id)),
    [currentSensors, allCatalogModules]
  )

  const toggleModule = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleConfirm = () => {
    const currentById = new Map(currentSensors.map((s) => [s.id, s]))
    const nextSensors: DashboardSensorItem[] = []

    currentSensors.forEach((existing) => {
      if (!selectedIds.has(existing.id)) return
      const fresh = allCatalogModules.get(existing.id)
      nextSensors.push(fresh ? { ...existing, ...fresh } : existing)
    })

    allCatalogModules.forEach((mod, id) => {
      if (selectedIds.has(id) && !currentById.has(id)) {
        nextSensors.push(mod)
      }
    })

    onSave(nextSensors)
    onOpenChange(false)
  }

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <select
          value={selectedEntityId}
          onChange={(e) => setSelectedEntityId(e.target.value)}
          disabled={loading || entities.length === 0}
          className="h-9 rounded-md border border-border bg-white px-3 text-sm"
        >
          {entities.length === 0 && <option>Sin entidades</option>}
          {entities.map((ent) => (
            <option key={ent._id} value={ent._id}>
              {ent.name}
            </option>
          ))}
        </select>
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por ID, nombre o área..."
            className="h-9 pl-8 text-sm"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-[220px]">
        {loading ? (
          <p className="py-8 text-center text-xs text-[#64748b]">Cargando módulos disponibles…</p>
        ) : error ? (
          <p className="py-8 text-center text-xs text-red-600">{error}</p>
        ) : (
          <>
            {orphanCurrentSensors.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-2">
                <p className="text-xs font-semibold text-amber-800">
                  Módulos actuales fuera de este inventario
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {orphanCurrentSensors.map((mod) => {
                    const meta = DOMAIN_META[mod.domain]
                    const Icon = meta.icon
                    const checked = selectedIds.has(mod.id)
                    return (
                      <label
                        key={mod.id}
                        className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs cursor-pointer ${
                          checked ? "bg-white border-[#00554f]/40" : "bg-white/60 border-black/10 opacity-70"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModule(mod.id)}
                          className="h-4 w-4 accent-[#00554f]"
                        />
                        <Icon size={13} className={meta.color} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-[#1e293b]">{mod.id}</p>
                          <p className="truncate text-[11px] text-[#64748b]">{mod.label}</p>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}

            {groupedByArea.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#64748b]">
                No hay módulos que coincidan con el filtro.
              </p>
            ) : (
              groupedByArea.map((group) => (
                <div key={group.groupId} className="rounded-lg border border-black/10 bg-[#f8fafc] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-[#1e293b]">{group.areaName}</p>
                      <p className="text-[11px] text-[#64748b]">Sede: {group.sedeName}</p>
                    </div>
                    <span className="text-[11px] text-[#64748b]">{group.modules.length} módulos</span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {group.modules.map((mod) => {
                      const meta = DOMAIN_META[mod.domain]
                      const Icon = meta.icon
                      const checked = selectedIds.has(mod.id)
                      return (
                        <label
                          key={mod.id}
                          className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs cursor-pointer transition ${
                            checked
                              ? "bg-[#00554f]/10 border-[#00554f]/40"
                              : "bg-white border-black/5 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleModule(mod.id)}
                            className="h-4 w-4 accent-[#00554f]"
                          />
                          <Icon size={14} className={`${meta.color} shrink-0`} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-[#1e293b]">{mod.id}</p>
                            <p className="truncate text-[11px] text-[#64748b]">{mod.label}</p>
                          </div>
                          <span className="text-[10px] text-[#94a3b8]">{meta.label}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </div>

      <DialogFooter className="flex items-center justify-between gap-2 border-t pt-3">
        <span className="text-xs text-[#64748b] mr-auto">
          Seleccionados: <strong className="text-[#1e293b]">{selectedIds.size}</strong>
        </span>
        <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
        <Button
          size="sm"
          onClick={handleConfirm}
          className="bg-[#00554f] hover:bg-[#004a45] text-white"
        >
          Aplicar cambios
        </Button>
      </DialogFooter>
    </>
  )
}

export const DashboardSensorsDialog = ({
  open,
  onOpenChange,
  currentSensors,
  onSave,
}: DashboardSensorsDialogProps) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Cpu size={17} className="text-[#00554f]" />
            Editar sensores y actuadores del dashboard
          </DialogTitle>
          <DialogDescription>
            Marca o desmarca módulos para agregar o quitar en este dashboard. Si tienes enlaces compartidos,
            se actualizarán automáticamente.
          </DialogDescription>
        </DialogHeader>

        {open && (
          <DashboardSensorsDialogBody
            currentSensors={currentSensors}
            onOpenChange={onOpenChange}
            onSave={onSave}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
