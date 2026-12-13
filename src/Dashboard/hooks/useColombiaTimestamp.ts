export const getColombiaTimestamp = (): string => {
  const now = new Date()
  const s = now.toLocaleString("sv-SE", { timeZone: "America/Bogota", hour12: false }).replace(" ", "T")
  return `${s}.${String(now.getMilliseconds()).padStart(3, "0")}`
}

/**
 * Normaliza timestamps provenientes de MongoDB (`createAt`), donde el backend
 * ya almacena la hora desplazada a GMT-5 pero serializada con sufijo `Z`.
 * Quita el sufijo UTC para evitar restar 5 horas una segunda vez.
 */
export const normalizeMongoColombiaTs = (raw?: string | null): string | null => {
  if (!raw || typeof raw !== "string") return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (trimmed.endsWith("Z")) {
    return trimmed.replace(/(\.\d+)?Z$/, "")
  }
  return toColombiaWall(trimmed)
}

export const toColombiaWall = (iso: string): string => {
  const isUTC = iso.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(iso)
  if (isUTC) {
    try {
      const d = new Date(iso)
      if (!Number.isNaN(d.getTime())) {
        const s = d.toLocaleString("sv-SE", { timeZone: "America/Bogota", hour12: false }).replace(" ", "T")
        return s
      }
    } catch { /* fallthrough */ }
  }
  return iso
}
