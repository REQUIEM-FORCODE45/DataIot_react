import type { ActuatorConfig } from "@/types/entidad"

export type DomainKey = "temp" | "energy" | "ambiente" | "actuator"

export interface DashboardSensorItem {
  id: string
  label: string
  domain: DomainKey
  areaName?: string
  sedeName?: string
  actuatorConfig?: ActuatorConfig
}

export interface WidgetDef {
  id: string
  label: string
}

export const TEMP_WIDGETS: WidgetDef[] = [
  { id: "gauge", label: "Medidor" },
  { id: "cooling", label: "Enfriamiento" },
  { id: "excursion", label: "Excursión" },
  { id: "history", label: "Histórico" },
]

export const ENERGY_WIDGETS: WidgetDef[] = [
  { id: "summary", label: "Resumen Potencia" },
  { id: "powers", label: "Potencias" },
  { id: "efficiency", label: "Eficiencia" },
  { id: "imbalance", label: "Desbalance" },
  { id: "voltage", label: "Tensiones" },
  { id: "frequency", label: "Frecuencia" },
]

export const ENV_WIDGETS: WidgetDef[] = [
  { id: "summary", label: "Resumen Ambiente" },
  { id: "co2", label: "CO₂" },
  { id: "comfort", label: "Confort" },
  { id: "correlation", label: "Correlación" },
]

export const ACTUATOR_WIDGETS: WidgetDef[] = [
  { id: "control", label: "Control MQTT" },
]

export const WIDGET_DEFS_BY_DOMAIN: Record<DomainKey, WidgetDef[]> = {
  temp: TEMP_WIDGETS,
  energy: ENERGY_WIDGETS,
  ambiente: ENV_WIDGETS,
  actuator: ACTUATOR_WIDGETS,
}

export const ALL_WIDGET_IDS_BY_DOMAIN: Record<DomainKey, string[]> = {
  temp: TEMP_WIDGETS.map((w) => w.id),
  energy: ENERGY_WIDGETS.map((w) => w.id),
  ambiente: ENV_WIDGETS.map((w) => w.id),
  actuator: ACTUATOR_WIDGETS.map((w) => w.id),
}

export const getWidgetLabel = (domain: DomainKey | undefined, widgetId: string): string => {
  if (domain && WIDGET_DEFS_BY_DOMAIN[domain]) {
    const found = WIDGET_DEFS_BY_DOMAIN[domain].find((w) => w.id === widgetId)
    if (found) return found.label
  }
  const all = [...TEMP_WIDGETS, ...ENERGY_WIDGETS, ...ENV_WIDGETS, ...ACTUATOR_WIDGETS]
  return all.find((w) => w.id === widgetId)?.label ?? widgetId
}

export const defaultWidgetIdsForDomain = (domain: DomainKey): string[] => {
  const allIds = ALL_WIDGET_IDS_BY_DOMAIN[domain] ?? []
  return domain === "energy" ? allIds.filter((id) => id !== "frequency") : allIds
}
