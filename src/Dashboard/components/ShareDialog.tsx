import { useCallback, useEffect, useState } from "react"
import axios from "axios"
import QRCode from "qrcode"
import { Link2, Copy, Check, Trash2, ShieldCheck, QrCode, Download, X } from "lucide-react"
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
import { Label } from "@/components/ui/label"
import { apiDashboards, type ShareInfo } from "@/api/dashboards"

interface ShareDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  dashboardId: string | null
}

const toLocalInput = (d: Date): string => {
  const pad = (n: number): string => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const defaultExpiry = (): string => {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  return toLocalInput(d)
}

const copyTextToClipboard = async (text: string): Promise<boolean> => {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      /* fallback abajo */
    }
  }
  try {
    const textarea = document.createElement("textarea")
    textarea.value = text
    textarea.setAttribute("readonly", "")
    textarea.style.position = "fixed"
    textarea.style.opacity = "0"
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand("copy")
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export const ShareDialog = ({ open, onOpenChange, dashboardId }: ShareDialogProps) => {
  const [shares, setShares] = useState<ShareInfo[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expiresAt, setExpiresAt] = useState(defaultExpiry)
  const [password, setPassword] = useState("")
  const [linkName, setLinkName] = useState("")
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<{ token: string; url: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null)
  const [qrTarget, setQrTarget] = useState<{ label: string; url: string; dataUrl: string } | null>(null)

  const loadShares = useCallback(async () => {
    if (!dashboardId) return
    setLoading(true)
    setError(null)
    try {
      const res = await apiDashboards.listShares(dashboardId)
      setShares(res.shares)
    } catch {
      setError("No se pudieron cargar los enlaces")
    } finally {
      setLoading(false)
    }
  }, [dashboardId])

  useEffect(() => {
    if (open) {
      setCreated(null)
      setCopied(false)
      setCopiedShareId(null)
      setQrTarget(null)
      setError(null)
      setExpiresAt(defaultExpiry())
      setPassword("")
      setLinkName("")
      loadShares()
    }
  }, [open, loadShares])

  const handleCreate = async () => {
    if (!dashboardId) return
    const expiresDate = new Date(expiresAt)
    if (isNaN(expiresDate.getTime()) || expiresDate.getTime() <= Date.now()) {
      setError("La fecha de vencimiento debe ser futura")
      return
    }
    if (password && password.length < 4) {
      setError("La clave debe tener al menos 4 caracteres")
      return
    }
    setCreating(true)
    setError(null)
    try {
      const res = await apiDashboards.createShare(dashboardId, {
        expires_at: expiresDate.toISOString(),
        ...(password ? { password } : {}),
        ...(linkName.trim() ? { name: linkName.trim() } : {}),
      })
      const url = `${window.location.origin}/s/${res.token}`
      setCreated({ token: res.token, url })
      setPassword("")
      loadShares()
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.data?.message) {
        setError(String(err.response.data.message))
      } else {
        setError("No se pudo crear el enlace")
      }
    } finally {
      setCreating(false)
    }
  }

  const handleCopy = async () => {
    if (!created) return
    const ok = await copyTextToClipboard(created.url)
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } else {
      setError("No se pudo copiar al portapapeles")
    }
  }

  const handleCopyShare = async (shareId: string, token: string) => {
    const url = `${window.location.origin}/s/${token}`
    const ok = await copyTextToClipboard(url)
    if (ok) {
      setCopiedShareId(shareId)
      window.setTimeout(() => setCopiedShareId((prev) => (prev === shareId ? null : prev)), 2000)
    } else {
      setError("No se pudo copiar al portapapeles")
    }
  }

  const handleShowQr = async (url: string, label: string) => {
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 240,
        margin: 2,
        color: { dark: "#0f172a", light: "#ffffff" },
      })
      setQrTarget({ label, url, dataUrl })
    } catch {
      setError("No se pudo generar el código QR")
    }
  }

  const handleDownloadQr = () => {
    if (!qrTarget) return
    const safeName = qrTarget.label.toLowerCase().replace(/[^a-z0-9_-]+/g, "-") || "dashboard"
    const link = document.createElement("a")
    link.href = qrTarget.dataUrl
    link.download = `qr-${safeName}.png`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleRevoke = async (shareId: string) => {
    if (!dashboardId) return
    try {
      await apiDashboards.revokeShare(dashboardId, shareId)
      setShares((prev) =>
        prev.map((s) =>
          (s._id ?? s.id) === shareId ? { ...s, is_active: false } : s
        )
      )
    } catch {
      setError("No se pudo revocar el enlace")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 size={16} className="text-[#00554f]" />
            Compartir dashboard
          </DialogTitle>
          <DialogDescription>
            El enlace muestra siempre el dashboard actual (referencia viva) hasta su
            vencimiento o revocación. Sin cuenta ni login.
          </DialogDescription>
        </DialogHeader>

        {!dashboardId ? (
          <p className="text-sm text-[#64748b]">
            Guarda primero el dashboard en el servidor para poder compartirlo.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="share-expires">Vence el *</Label>
                <Input
                  id="share-expires"
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="share-password">Clave (opcional)</Label>
                <Input
                  id="share-password"
                  type="password"
                  placeholder="Mín. 4 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="share-name">Nombre del enlace (opcional)</Label>
              <Input
                id="share-name"
                placeholder="Ej: Sala de ordeño — turno noche"
                value={linkName}
                onChange={(e) => setLinkName(e.target.value)}
              />
            </div>
            <Button
              onClick={handleCreate}
              disabled={creating}
              size="sm"
              className="bg-[#003d3a] hover:bg-[#002f2d] text-white"
            >
              {creating ? "Creando…" : "Crear enlace"}
            </Button>

            {created && (
              <div className="rounded-[12px] border border-[#00554f]/30 bg-[#00554f]/5 p-3 space-y-2">
                <p className="text-xs font-semibold text-[#00554f]">
                  Enlace listo para compartir:
                </p>
                <p className="break-all rounded-md bg-white border border-black/10 px-2 py-1.5 text-xs text-[#1e293b]">
                  {created.url}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={handleCopy} variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    {copied ? "Copiado" : "Copiar enlace"}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleShowQr(created.url, linkName.trim() || "enlace")}
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 text-xs"
                  >
                    <QrCode size={13} />
                    Ver QR
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.2em] text-[#64748b]">
                Enlaces ({shares.filter((s) => s.is_active !== false).length} activos)
              </p>
              {loading ? (
                <p className="text-xs text-[#64748b]">Cargando…</p>
              ) : shares.length === 0 ? (
                <p className="text-xs text-[#64748b]">Aún no hay enlaces para este dashboard.</p>
              ) : (
                <ul className="space-y-2 max-h-48 overflow-y-auto">
                  {shares.map((s) => {
                    const sid = String(s._id ?? s.id ?? s.prefix)
                    const active = s.is_active !== false
                    return (
                      <li
                        key={sid}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                          active ? "border-black/10 bg-white" : "border-black/5 bg-[#f8fafc] opacity-60"
                        }`}
                      >
                        <span className="font-mono font-semibold text-[#1e293b]">{s.prefix}…</span>
                        {s.name && <span className="truncate text-[#64748b]">{s.name}</span>}
                        {s.protected && (
                          <span className="inline-flex items-center gap-0.5 text-[#64748b]">
                            <ShieldCheck size={12} /> clave
                          </span>
                        )}
                        <span className="ml-auto whitespace-nowrap text-[#94a3b8]">
                          {s.expires_at ? `vence ${new Date(s.expires_at).toLocaleDateString()}` : ""}
                        </span>
                        {active && s.token && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCopyShare(sid, s.token!)}
                              title="Copiar enlace compartido"
                              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#00554f] hover:bg-[#00554f]/10"
                            >
                              {copiedShareId === sid ? <Check size={12} /> : <Copy size={12} />}
                              <span>{copiedShareId === sid ? "Copiado" : "Copiar"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleShowQr(`${window.location.origin}/s/${s.token!}`, s.name || s.prefix)
                              }
                              title="Mostrar código QR para abrir en celular"
                              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#1e293b] hover:bg-slate-100"
                            >
                              <QrCode size={12} />
                              <span>QR</span>
                            </button>
                          </>
                        )}
                        {active && !s.token && (
                          <span
                            title="Enlace creado antes de activar la recuperación de copia"
                            className="text-[10px] text-[#94a3b8]"
                          >
                            solo prefijo
                          </span>
                        )}
                        {active && (
                          <button
                            type="button"
                            onClick={() => handleRevoke(sid)}
                            title="Revocar enlace (efecto inmediato)"
                            className="rounded p-1 text-[#64748b] hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            {qrTarget && (
              <div className="rounded-[12px] border border-black/10 bg-[#f8fafc] p-3 flex flex-col items-center gap-2 text-center">
                <div className="w-full flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#1e293b] truncate">
                    QR para celular — {qrTarget.label}
                  </p>
                  <button
                    type="button"
                    onClick={() => setQrTarget(null)}
                    aria-label="Cerrar QR"
                    className="rounded p-1 text-[#64748b] hover:text-[#1e293b]"
                  >
                    <X size={13} />
                  </button>
                </div>
                <img
                  src={qrTarget.dataUrl}
                  alt={`Código QR para ${qrTarget.label}`}
                  className="h-44 w-44 rounded-lg border border-black/10 bg-white p-1.5"
                />
                <p className="text-[11px] text-[#64748b]">
                  Escanea con la cámara del celular para abrir el dashboard público.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadQr}
                  className="h-7 gap-1.5 text-xs"
                >
                  <Download size={13} />
                  Descargar QR
                </Button>
              </div>
            )}

            {error && <p className="text-xs text-red-600">{error}</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
