import { useEffect, useRef, useState } from "react"
import {
  Check,
  ImagePlus,
  Loader2,
  Palette,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { fileToLogoDataUrl, LogoError } from "@/lib/image"
import {
  ACCENT_PRESETS,
  BACKGROUND_PRESETS,
  DEFAULT_APPEARANCE,
  THEME_PRESETS,
  appearanceToCssVars,
  isDarkColor,
  isHexColor,
  mixHex,
  normalizeAppearance,
  type BackgroundPreset,
  type SharedAppearance,
  type ThemePreset,
} from "@/types/shared-appearance"

interface SharedAppearanceMenuProps {
  appearance: SharedAppearance
  saving: boolean
  error: string | null
  onSave: (next: SharedAppearance) => Promise<boolean>
  onReset: () => Promise<boolean>
  onClearError: () => void
}

const formatUpdatedAt = (value?: string | null): string | null => {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString()
}

export const SharedAppearanceMenu = ({
  appearance,
  saving,
  error,
  onSave,
  onReset,
  onClearError,
}: SharedAppearanceMenuProps) => {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<SharedAppearance>(appearance)
  const [logoBusy, setLogoBusy] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const appearanceRef = useRef(appearance)
  appearanceRef.current = appearance

  useEffect(() => {
    if (!open) return
    setDraft(appearanceRef.current)
    setLogoError(null)
    onClearError()
  }, [open, onClearError])

  const updateAccent = (accent: string) => {
    if (!isHexColor(accent)) return
    setDraft((prev) => ({
      ...prev,
      accent: accent.toLowerCase(),
      accentStrong: mixHex(accent, "#000000", 0.2),
    }))
  }

  const applyBackground = (preset: BackgroundPreset) => {
    setDraft((prev) => ({
      ...prev,
      background: preset.background,
      surface: preset.surface,
      text: preset.text,
      muted: preset.muted,
    }))
  }

  const applySurface = (surface: string) => {
    if (!isHexColor(surface)) return
    setDraft((prev) => ({ ...prev, surface: surface.toLowerCase() }))
  }

  const applyThemePreset = (preset: ThemePreset) => {
    setDraft((prev) => ({
      ...prev,
      accent: preset.accent,
      accentStrong: preset.accentStrong,
      background: preset.background,
      surface: preset.surface,
      text: preset.text,
      muted: preset.muted,
    }))
  }

  const applyBackgroundColor = (background: string) => {
    if (!isHexColor(background)) return
    const dark = isDarkColor(background)
    setDraft((prev) => ({
      ...prev,
      background: background.toLowerCase(),
      text: dark ? "#f1f5f9" : "#1e293b",
      muted: dark ? "#94a3b8" : "#64748b",
    }))
  }

  const automaticSurface = isDarkColor(draft.background) ? "#1e293b" : "#ffffff"
  const surfacePresets = [
    { name: "Automático", value: automaticSurface },
    { name: "Blanco", value: "#ffffff" },
    { name: "Oscuro", value: "#1e293b" },
  ]

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return
    setLogoBusy(true)
    setLogoError(null)
    try {
      const dataUrl = await fileToLogoDataUrl(file)
      setDraft((prev) => ({ ...prev, logo: dataUrl }))
    } catch (err: unknown) {
      setLogoError(err instanceof LogoError ? err.message : "No se pudo procesar el logo.")
    } finally {
      setLogoBusy(false)
    }
  }

  const handleSave = async () => {
    const ok = await onSave(normalizeAppearance(draft))
    if (ok) setOpen(false)
  }

  const handleReset = async () => {
    if (!window.confirm("¿Restablecer el logo y los colores para todos los visitantes del enlace?")) {
      return
    }
    const ok = await onReset()
    if (ok) {
      setDraft({ ...DEFAULT_APPEARANCE })
      setOpen(false)
    }
  }

  const preview = normalizeAppearance(draft)
  const previewStyle = appearanceToCssVars(preview)
  const shellStyle = appearanceToCssVars(appearance)
  const updatedAt = formatUpdatedAt(appearance.updated_at)
  const visibleError = logoError ?? error

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          title="Personalizar logo y colores del enlace"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--widget-border)] bg-[var(--shared-surface)] px-3 text-[11px] font-medium text-[var(--widget-text)] shadow-sm transition-colors hover:bg-[var(--widget-accent-soft)]"
        >
          <Palette size={13} className="text-[var(--widget-accent)]" />
          <span className="hidden sm:inline">Personalizar</span>
        </button>
      </SheetTrigger>

      <SheetContent
        side="right"
        style={shellStyle}
        className="w-full border-[var(--shared-border)] bg-[var(--shared-bg)] text-[var(--shared-text)] sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 text-base">
            <Palette size={16} className="text-[var(--shared-accent-text)]" />
            Apariencia del enlace
          </SheetTitle>
          <SheetDescription className="text-xs text-[var(--shared-muted)]">
            Opcional. Los cambios los verán todos los que abran este enlace.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-2">
          <section className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--shared-muted)]">
              Vista previa
            </p>
            <div
              style={previewStyle}
              className="space-y-3 rounded-[12px] border border-[var(--shared-border)] bg-[var(--shared-bg)] p-3"
            >
              <div className="flex items-center gap-2">
                {preview.logo ? (
                  <img
                    src={preview.logo}
                    alt="Logo del dashboard"
                    className="h-8 w-auto max-w-[130px] object-contain"
                  />
                ) : (
                  <span className="text-sm font-semibold text-[var(--shared-text)]">
                    Dashboard compartido
                  </span>
                )}
                <span className="ml-auto rounded-full bg-[var(--shared-accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--shared-accent-text)]">
                  En vivo
                </span>
              </div>

              <div className="rounded-lg border border-[var(--widget-border)] bg-[var(--widget-surface)] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-[var(--widget-muted)]">
                    Widget
                  </span>
                  <span className="rounded-full bg-[var(--state-ok-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--state-ok)]">
                    En vivo
                  </span>
                </div>
                <p className="mt-1 text-xl font-semibold text-[var(--widget-text)]">
                  24.5 <span className="text-xs font-normal text-[var(--widget-muted)]">°C</span>
                </p>
                <div className="mt-2 h-2 rounded-full bg-[var(--widget-surface-alt)]">
                  <div className="h-full w-2/3 rounded-full bg-[var(--widget-accent)]" />
                </div>
              </div>

              <p className="text-[10px] text-[var(--shared-muted)]">
                Cabecera, widgets y gráficas usan los mismos colores.
              </p>
            </div>
          </section>

          <section className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--shared-muted)]">
              Temas elegantes
            </p>
            <div className="grid grid-cols-2 gap-2">
              {THEME_PRESETS.map((preset) => {
                const selected =
                  draft.accent.toLowerCase() === preset.accent.toLowerCase() &&
                  draft.background.toLowerCase() === preset.background.toLowerCase() &&
                  draft.surface.toLowerCase() === preset.surface.toLowerCase()
                return (
                  <button
                    key={preset.name}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => applyThemePreset(preset)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      selected
                        ? "border-[var(--shared-accent)] bg-[var(--shared-accent-soft)]"
                        : "border-[var(--shared-border)] hover:bg-[var(--shared-accent-soft)]"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center gap-1.5">
                      <span
                        className="h-4 w-4 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.background }}
                        title="Fondo"
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.surface }}
                        title="Tarjetas"
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.accent }}
                        title="Acento"
                      />
                      {selected && <Check size={12} className="ml-auto text-[var(--shared-accent-text)]" />}
                    </div>
                    <p className="text-[11px] font-semibold text-[var(--shared-text)] leading-tight">
                      {preset.name}
                    </p>
                    <p className="text-[10px] text-[var(--shared-muted)] leading-tight">
                      {preset.subtitle}
                    </p>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--shared-muted)]">
              Logo
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {draft.logo ? (
                <img
                  src={draft.logo}
                  alt="Logo actual"
                  className="h-10 w-auto max-w-[140px] rounded border border-[var(--shared-border)] bg-white object-contain p-1"
                />
              ) : (
                <span className="inline-flex h-10 items-center rounded border border-dashed border-[var(--shared-border)] px-3 text-[11px] text-[var(--shared-muted)]">
                  Sin logo
                </span>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ""
                  void handleLogoFile(file)
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={logoBusy || saving}
                onClick={() => fileInputRef.current?.click()}
                className="h-8 gap-1.5 border-[var(--shared-border)] bg-transparent text-xs text-[var(--shared-text)] hover:bg-[var(--shared-accent-soft)]"
              >
                {logoBusy ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                {draft.logo ? "Cambiar" : "Subir logo"}
              </Button>
              {draft.logo && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => setDraft((prev) => ({ ...prev, logo: null }))}
                  className="h-8 gap-1.5 text-xs text-[var(--shared-muted)] hover:text-red-600"
                >
                  <Trash2 size={13} />
                  Quitar
                </Button>
              )}
            </div>
            <p className="text-[11px] text-[var(--shared-muted)]">
              PNG, JPG o WEBP. Se optimiza automáticamente para el dashboard.
            </p>
          </section>

          <section className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--shared-muted)]">
              Color de acento
            </p>
            <div className="flex flex-wrap gap-2">
              {ACCENT_PRESETS.map((preset) => {
                const selected = draft.accent.toLowerCase() === preset.accent.toLowerCase()
                return (
                  <button
                    key={preset.name}
                    type="button"
                    title={preset.name}
                    aria-label={`Color ${preset.name}`}
                    aria-pressed={selected}
                    onClick={() => setDraft((prev) => ({ ...prev, accent: preset.accent, accentStrong: preset.accentStrong }))}
                    className={`relative flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform hover:scale-105 ${
                      selected ? "border-[var(--shared-text)]" : "border-transparent"
                    }`}
                    style={{ backgroundColor: preset.accent }}
                  >
                    {selected && <Check size={14} className="text-white drop-shadow" />}
                  </button>
                )
              })}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Color de acento personalizado"
                value={draft.accent}
                onChange={(e) => updateAccent(e.target.value)}
                className="h-9 w-12 cursor-pointer rounded border border-[var(--shared-border)] bg-transparent p-0.5"
              />
              <span className="font-mono text-xs text-[var(--shared-muted)]">{draft.accent}</span>
              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[var(--shared-accent-soft)] px-2.5 py-1 text-[10px] font-medium text-[var(--shared-accent-text)]">
                <ImagePlus size={12} /> Acento
              </span>
            </div>
          </section>

          <section className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--shared-muted)]">
              Fondo de página
            </p>
            <div className="grid grid-cols-3 gap-2">
              {BACKGROUND_PRESETS.map((preset) => {
                const selected = draft.background.toLowerCase() === preset.background.toLowerCase()
                return (
                  <button
                    key={preset.name}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => applyBackground(preset)}
                    className={`rounded-lg border p-2 text-left transition-colors ${
                      selected
                        ? "border-[var(--shared-accent)] bg-[var(--shared-accent-soft)]"
                        : "border-[var(--shared-border)] hover:bg-[var(--shared-accent-soft)]"
                    }`}
                  >
                    <span
                      className="mb-1.5 block h-6 w-full rounded border border-[var(--shared-border)]"
                      style={{ backgroundColor: preset.background }}
                    />
                    <span className="text-[11px] font-medium text-[var(--shared-text)]">
                      {preset.name}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Color personalizado del fondo de página"
                value={draft.background}
                onChange={(e) => applyBackgroundColor(e.target.value)}
                className="h-9 w-12 cursor-pointer rounded border border-[var(--shared-border)] bg-transparent p-0.5"
              />
              <span className="font-mono text-xs text-[var(--shared-muted)]">{draft.background}</span>
              <span
                className="ml-auto h-6 w-6 rounded-full border border-[var(--shared-border)]"
                style={{ backgroundColor: draft.background }}
                title="Fondo de página actual"
              />
            </div>
          </section>

          <section className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--shared-muted)]">
              Tarjetas de widgets
            </p>
            <div className="grid grid-cols-3 gap-2">
              {surfacePresets.map((preset) => {
                const selected = draft.surface.toLowerCase() === preset.value.toLowerCase()
                return (
                  <button
                    key={preset.name}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => applySurface(preset.value)}
                    className={`rounded-lg border p-2 text-left transition-colors ${
                      selected
                        ? "border-[var(--shared-accent)] bg-[var(--shared-accent-soft)]"
                        : "border-[var(--shared-border)] hover:bg-[var(--shared-accent-soft)]"
                    }`}
                  >
                    <span
                      className="mb-1.5 block h-6 w-full rounded border border-[var(--shared-border)]"
                      style={{ backgroundColor: preset.value }}
                    />
                    <span className="text-[11px] font-medium text-[var(--shared-text)]">
                      {preset.name}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Color de las tarjetas de widgets"
                value={draft.surface}
                onChange={(e) => applySurface(e.target.value)}
                className="h-9 w-12 cursor-pointer rounded border border-[var(--shared-border)] bg-transparent p-0.5"
              />
              <span className="font-mono text-xs text-[var(--shared-muted)]">{draft.surface}</span>
              <span
                className="ml-auto h-6 w-6 rounded-full border border-[var(--shared-border)]"
                style={{ backgroundColor: draft.surface }}
                title="Superficie actual de los widgets"
              />
            </div>
            <p className="text-[11px] text-[var(--shared-muted)]">
              El texto, los bordes y las gráficas se ajustan automáticamente al contraste.
            </p>
          </section>

          {updatedAt && (
            <p className="text-[10px] text-[var(--shared-muted)]">
              Última actualización: {updatedAt}
            </p>
          )}

          {visibleError && <p className="text-xs text-red-600">{visibleError}</p>}
        </div>

        <SheetFooter className="border-t border-[var(--shared-border)]">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={() => void handleSave()}
              className="bg-[var(--shared-accent)] text-[var(--shared-on-accent)] hover:bg-[var(--shared-accent-strong)]"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              {saving ? "Guardando…" : "Guardar cambios"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() => setOpen(false)}
              className="border-[var(--shared-border)] bg-transparent text-[var(--shared-text)] hover:bg-[var(--shared-accent-soft)]"
            >
              Descartar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => void handleReset()}
              className="ml-auto h-8 gap-1.5 text-xs text-[var(--shared-muted)] hover:text-red-600"
            >
              <RotateCcw size={13} />
              Restablecer
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
