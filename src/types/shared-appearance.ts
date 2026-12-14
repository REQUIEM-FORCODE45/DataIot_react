import type { CSSProperties } from "react"

/**
 * Personalización visual de un enlace compartido (`/s/:token`).
 * Vive en el documento `sharelinks` del backend y la comparten todos los
 * visitantes del enlace. Si no existe, se usan los valores por defecto
 * (los mismos que la vista actual de DataIoT).
 */
export interface SharedAppearance {
  logo: string | null
  accent: string
  accentStrong: string
  background: string
  surface: string
  text: string
  muted: string
  updated_at?: string | null
}

export const DEFAULT_APPEARANCE: SharedAppearance = {
  logo: null,
  accent: "#00554f",
  accentStrong: "#003d3a",
  background: "#f8fafc",
  surface: "#ffffff",
  text: "#1e293b",
  muted: "#64748b",
}

export const APPEARANCE_COLOR_KEYS = [
  "accent",
  "accentStrong",
  "background",
  "surface",
  "text",
  "muted",
] as const

export type AppearanceColorKey = (typeof APPEARANCE_COLOR_KEYS)[number]

export interface AccentPreset {
  name: string
  accent: string
  accentStrong: string
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { name: "DataIoT", accent: "#00554f", accentStrong: "#003d3a" },
  { name: "Azul", accent: "#1d4ed8", accentStrong: "#1e40af" },
  { name: "Violeta", accent: "#6d28d9", accentStrong: "#5b21b6" },
  { name: "Naranja", accent: "#c2410c", accentStrong: "#9a3412" },
  { name: "Rojo", accent: "#b91c1c", accentStrong: "#991b1b" },
  { name: "Cian", accent: "#0e7490", accentStrong: "#155e75" },
]

export interface BackgroundPreset {
  name: string
  background: string
  surface: string
  text: string
  muted: string
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  { name: "Claro", background: "#f8fafc", surface: "#ffffff", text: "#1e293b", muted: "#64748b" },
  { name: "Blanco", background: "#ffffff", surface: "#ffffff", text: "#1e293b", muted: "#64748b" },
  { name: "Oscuro", background: "#0f172a", surface: "#1e293b", text: "#f1f5f9", muted: "#94a3b8" },
]

export interface ThemePreset {
  name: string
  subtitle: string
  accent: string
  accentStrong: string
  background: string
  surface: string
  text: string
  muted: string
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    name: "Esmeralda DataIoT",
    subtitle: "Claro institucional",
    accent: "#00554f",
    accentStrong: "#003d3a",
    background: "#f8fafc",
    surface: "#ffffff",
    text: "#1e293b",
    muted: "#64748b",
  },
  {
    name: "Noche Ártica",
    subtitle: "Azul profundo y cian",
    accent: "#0284c7",
    accentStrong: "#0369a1",
    background: "#0b1120",
    surface: "#131c31",
    text: "#f1f5f9",
    muted: "#94a3b8",
  },
  {
    name: "Obsidiana & Jade",
    subtitle: "Oscuro minimalista",
    accent: "#059669",
    accentStrong: "#047857",
    background: "#090d16",
    surface: "#111827",
    text: "#f8fafc",
    muted: "#9ca3af",
  },
  {
    name: "Índigo Ejecutivo",
    subtitle: "Pizarra limpia",
    accent: "#3730a3",
    accentStrong: "#312e81",
    background: "#f1f5f9",
    surface: "#ffffff",
    text: "#0f172a",
    muted: "#475569",
  },
  {
    name: "Arena & Terracota",
    subtitle: "Cálido editorial",
    accent: "#b45309",
    accentStrong: "#92400e",
    background: "#faf7f2",
    surface: "#ffffff",
    text: "#292524",
    muted: "#78716c",
  },
  {
    name: "Grafito & Ámbar",
    subtitle: "Industrial nocturno",
    accent: "#d97706",
    accentStrong: "#b45309",
    background: "#18181b",
    surface: "#27272a",
    text: "#fafafa",
    muted: "#a1a1aa",
  },
]

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
const LOGO_DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,/
const MAX_LOGO_CHARS = 90000

export const isHexColor = (value: unknown): value is string =>
  typeof value === "string" && HEX_COLOR_RE.test(value)

/**
 * Normaliza lo que llega del servidor (o de la caché local) para que la UI
 * nunca reciba colores/logo inválidos ni campos inesperados.
 */
export const normalizeAppearance = (
  raw?: Partial<SharedAppearance> | null,
): SharedAppearance => {
  const next: SharedAppearance = { ...DEFAULT_APPEARANCE }
  if (!raw || typeof raw !== "object") return next

  for (const key of APPEARANCE_COLOR_KEYS) {
    const value = raw[key]
    if (isHexColor(value)) next[key] = value.toLowerCase()
  }

  if (raw.logo === null || raw.logo === "") {
    next.logo = null
  } else if (
    typeof raw.logo === "string" &&
    raw.logo.length <= MAX_LOGO_CHARS &&
    LOGO_DATA_URL_RE.test(raw.logo)
  ) {
    next.logo = raw.logo
  }

  if (typeof raw.updated_at === "string") next.updated_at = raw.updated_at
  return next
}

const parseHex = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
]

const toHexPart = (value: number): string =>
  Math.round(Math.min(255, Math.max(0, value)))
    .toString(16)
    .padStart(2, "0")

/** Convierte #rrggbb a rgba() con el alfa indicado. */
export const hexToRgba = (hex: string, alpha: number): string => {
  const safe = isHexColor(hex) ? hex : DEFAULT_APPEARANCE.accent
  const [r, g, b] = parseHex(safe)
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha))})`
}

/**
 * Paleta resuelta (hex/rgba) para lo que no puede leer variables CSS:
 * Plotly, SVG y controles nativos.
 */
export interface DashboardThemePalette {
  /** La superficie de las tarjetas/widgets es oscura. */
  isDark: boolean
  /** El fondo de página es oscuro. */
  pageDark: boolean

  // Página
  pageBg: string
  pageText: string
  pageMuted: string
  pageBorder: string
  accent: string
  accentStrong: string
  accentText: string
  accentSoft: string
  onAccent: string

  // Widgets
  surface: string
  surfaceAlt: string
  panel: string
  text: string
  muted: string
  subtle: string
  border: string
  borderSoft: string
  grid: string
  axis: string
  widgetAccent: string
  widgetAccentStrong: string
  widgetAccentSoft: string
  onWidgetAccent: string
  accentFill: string

  // Estados semánticos
  ok: string
  okSoft: string
  okBorder: string
  warn: string
  warnSoft: string
  warnBorder: string
  danger: string
  dangerSoft: string
  dangerBorder: string
  info: string
  infoSoft: string
  infoBorder: string
  neutral: string
  neutralSoft: string
  neutralBorder: string

  // Dominios
  domainTemp: string
  domainEnergy: string
  domainEnvironment: string
  domainActuator: string

  // Series de gráficas (tonos brillantes, legibles sobre la superficie)
  chartOk: string
  chartWarn: string
  chartInfo: string
  chartDanger: string
}

/** Acento legible sobre un fondo concreto (aclara u oscurece si hace falta). */
const readableAccent = (accent: string, background: string): string => {
  if (isDarkColor(background)) return mixHex(accent, "#ffffff", 0.5)
  return isDarkColor(accent) ? accent : mixHex(accent, "#000000", 0.35)
}

export const appearanceToPalette = (input: SharedAppearance): DashboardThemePalette => {
  const appearance = normalizeAppearance(input)
  const pageDark = isDarkColor(appearance.background)
  const surfaceDark = isDarkColor(appearance.surface)

  const text = surfaceDark ? "#f1f5f9" : "#1e293b"
  const muted = surfaceDark ? "#94a3b8" : "#64748b"
  const subtle = surfaceDark ? "#64748b" : "#94a3b8"
  const border = surfaceDark ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.10)"
  const borderSoft = surfaceDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 23, 42, 0.05)"

  const widgetAccent = readableAccent(appearance.accent, appearance.surface)
  const widgetAccentStrong = mixHex(widgetAccent, "#000000", 0.2)
  const widgetAccentSoft = mixHex(appearance.surface, widgetAccent, surfaceDark ? 0.2 : 0.1)
  const accentFill = hexToRgba(widgetAccent, surfaceDark ? 0.22 : 0.12)

  const surfaceAlt = surfaceDark
    ? mixHex(appearance.surface, "#ffffff", 0.06)
    : mixHex(appearance.surface, "#1e293b", 0.035)
  const panel = mixHex(appearance.surface, text, 0.07)
  const grid = mixHex(appearance.surface, text, 0.06)

  const states = surfaceDark
    ? {
        ok: "#34d399",
        okSoft: "rgba(16, 185, 129, 0.18)",
        okBorder: "rgba(52, 211, 153, 0.35)",
        warn: "#fbbf24",
        warnSoft: "rgba(245, 158, 11, 0.18)",
        warnBorder: "rgba(251, 191, 36, 0.35)",
        danger: "#f87171",
        dangerSoft: "rgba(239, 68, 68, 0.18)",
        dangerBorder: "rgba(248, 113, 113, 0.35)",
        info: "#60a5fa",
        infoSoft: "rgba(59, 130, 246, 0.18)",
        infoBorder: "rgba(96, 165, 250, 0.35)",
        neutral: "#cbd5e1",
        neutralSoft: "rgba(148, 163, 184, 0.16)",
        neutralBorder: "rgba(148, 163, 184, 0.30)",
      }
    : {
        ok: "#059669",
        okSoft: "#d1fae5",
        okBorder: "#6ee7b7",
        warn: "#d97706",
        warnSoft: "#fef3c7",
        warnBorder: "#fcd34d",
        danger: "#dc2626",
        dangerSoft: "#fee2e2",
        dangerBorder: "#fca5a5",
        info: "#2563eb",
        infoSoft: "#dbeafe",
        infoBorder: "#93c5fd",
        neutral: "#475569",
        neutralSoft: "#f1f5f9",
        neutralBorder: "#e2e8f0",
      }

  return {
    isDark: surfaceDark,
    pageDark,
    pageBg: appearance.background,
    pageText: appearance.text,
    pageMuted: appearance.muted,
    pageBorder: pageDark ? "rgba(255, 255, 255, 0.16)" : "rgba(15, 23, 42, 0.10)",
    accent: appearance.accent,
    accentStrong: appearance.accentStrong,
    accentText: readableAccent(appearance.accent, appearance.background),
    accentSoft: mixHex(appearance.background, appearance.accent, pageDark ? 0.24 : 0.1),
    onAccent: isDarkColor(appearance.accent) ? "#ffffff" : "#0f172a",
    surface: appearance.surface,
    surfaceAlt,
    panel,
    text,
    muted,
    subtle,
    border,
    borderSoft,
    grid,
    axis: muted,
    widgetAccent,
    widgetAccentStrong,
    widgetAccentSoft,
    onWidgetAccent: isDarkColor(widgetAccent) ? "#ffffff" : "#0f172a",
    accentFill,
    ...states,
    domainTemp: widgetAccent,
    domainEnergy: surfaceDark ? "#fbbf24" : "#d97706",
    domainEnvironment: surfaceDark ? "#34d399" : "#059669",
    domainActuator: surfaceDark ? "#818cf8" : "#4f46e5",
    chartOk: surfaceDark ? "#34d399" : "#22c55e",
    chartWarn: surfaceDark ? "#fbbf24" : "#eab308",
    chartInfo: surfaceDark ? "#60a5fa" : "#3b82f6",
    chartDanger: surfaceDark ? "#f87171" : "#ef4444",
  }
}

/** Mezcla `ratio` partes de `overlay` sobre `base` (ambos #rrggbb). */
export const mixHex = (base: string, overlay: string, ratio: number): string => {
  const safeBase = isHexColor(base) ? base : DEFAULT_APPEARANCE.background
  const safeOverlay = isHexColor(overlay) ? overlay : DEFAULT_APPEARANCE.accent
  const [br, bg, bb] = parseHex(safeBase)
  const [or, og, ob] = parseHex(safeOverlay)
  const t = Math.min(1, Math.max(0, ratio))
  return `#${toHexPart(br + (or - br) * t)}${toHexPart(bg + (og - bg) * t)}${toHexPart(bb + (ob - bb) * t)}`
}

/** Luminancia relativa simplificada (0 = negro, 1 = blanco). */
export const isDarkColor = (hex: string): boolean => {
  const safe = isHexColor(hex) ? hex : DEFAULT_APPEARANCE.background
  const [r, g, b] = parseHex(safe)
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5
}

export type SharedAppearanceStyle = CSSProperties & Record<`--shared-${string}` | `--widget-${string}` | `--state-${string}` | `--domain-${string}`, string>

/**
 * Variables CSS que consume `SharedDashboardPage` y la familia de widgets.
 * Las derivadas se calculan aquí para no persistirlas ni depender de
 * `color-mix`.
 */
export const appearanceToCssVars = (input: SharedAppearance): SharedAppearanceStyle => {
  const appearance = normalizeAppearance(input)
  const palette = appearanceToPalette(appearance)

  return {
    colorScheme: palette.pageDark ? "dark" : "light",
    "--shared-accent": palette.accent,
    "--shared-accent-strong": palette.accentStrong,
    "--shared-accent-text": palette.accentText,
    "--shared-accent-soft": palette.accentSoft,
    "--shared-bg": palette.pageBg,
    "--shared-surface": palette.surface,
    "--shared-text": palette.pageText,
    "--shared-muted": palette.pageMuted,
    "--shared-border": palette.pageBorder,
    "--shared-on-accent": palette.onAccent,

    "--widget-surface": palette.surface,
    "--widget-surface-alt": palette.surfaceAlt,
    "--widget-panel": palette.panel,
    "--widget-text": palette.text,
    "--widget-muted": palette.muted,
    "--widget-subtle": palette.subtle,
    "--widget-border": palette.border,
    "--widget-border-soft": palette.borderSoft,
    "--widget-accent": palette.widgetAccent,
    "--widget-accent-strong": palette.widgetAccentStrong,
    "--widget-accent-soft": palette.widgetAccentSoft,
    "--widget-on-accent": palette.onWidgetAccent,
    "--widget-grid": palette.grid,
    "--widget-axis": palette.axis,

    "--state-ok": palette.ok,
    "--state-ok-soft": palette.okSoft,
    "--state-ok-border": palette.okBorder,
    "--state-warn": palette.warn,
    "--state-warn-soft": palette.warnSoft,
    "--state-warn-border": palette.warnBorder,
    "--state-danger": palette.danger,
    "--state-danger-soft": palette.dangerSoft,
    "--state-danger-border": palette.dangerBorder,
    "--state-info": palette.info,
    "--state-info-soft": palette.infoSoft,
    "--state-info-border": palette.infoBorder,
    "--state-neutral": palette.neutral,
    "--state-neutral-soft": palette.neutralSoft,
    "--state-neutral-border": palette.neutralBorder,

    "--domain-temp": palette.domainTemp,
    "--domain-energy": palette.domainEnergy,
    "--domain-environment": palette.domainEnvironment,
    "--domain-actuator": palette.domainActuator,
  }
}

export const readAppearanceCache = (token?: string | null): SharedAppearance => {
  if (!token) return { ...DEFAULT_APPEARANCE }
  try {
    const raw = localStorage.getItem(`dataiot:shared-appearance:v1:${token}`)
    return normalizeAppearance(raw ? JSON.parse(raw) : null)
  } catch {
    return { ...DEFAULT_APPEARANCE }
  }
}

export const writeAppearanceCache = (
  token: string | null | undefined,
  appearance: SharedAppearance,
): void => {
  if (!token) return
  try {
    localStorage.setItem(`dataiot:shared-appearance:v1:${token}`, JSON.stringify(appearance))
  } catch {
    /* modo incógnito o cuota llena: la caché es solo una mejora opcional */
  }
}
