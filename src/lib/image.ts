/**
 * Convierte un archivo de imagen en un logo listo para guardar en `sharelinks`.
 *
 * - Solo PNG/JPEG/WEBP (SVG se rechaza: puede contener scripts).
 * - Redimensiona a 256 px máx. y reexporta en WEBP (o PNG si el navegador no
 *   soporta WEBP). El canvas elimina metadatos del archivo original.
 * - El resultado debe caber en el límite del backend (90 000 caracteres),
 *   que a su vez deja margen al límite de 100 KB de express.json().
 */
const MAX_SOURCE_BYTES = 4 * 1024 * 1024
const MAX_OUTPUT_CHARS = 90000
const MAX_DIMENSION = 256
const WEBP_QUALITIES = [0.85, 0.7, 0.55]
const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"])

export class LogoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "LogoError"
  }
}

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.onerror = () => reject(new LogoError("No se pudo leer la imagen."))
    reader.readAsDataURL(file)
  })

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new LogoError("El archivo no parece una imagen válida."))
    img.src = src
  })

export const fileToLogoDataUrl = async (file: File): Promise<string> => {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new LogoError("Formato no permitido. Usa PNG, JPG o WEBP.")
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new LogoError("La imagen supera 4 MB. Usa una más liviana.")
  }

  const source = await readFileAsDataUrl(file)
  const img = await loadImage(source)

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * scale))
  const height = Math.max(1, Math.round(img.height * scale))

  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new LogoError("El navegador no pudo procesar la imagen.")

  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0, width, height)

  let output = ""
  for (const quality of WEBP_QUALITIES) {
    output = canvas.toDataURL("image/webp", quality)
    if (!output.startsWith("data:image/webp")) {
      output = canvas.toDataURL("image/png")
      break
    }
    if (output.length <= MAX_OUTPUT_CHARS) break
  }

  if (output.length > MAX_OUTPUT_CHARS) {
    throw new LogoError("El logo sigue siendo demasiado grande. Prueba con una imagen más simple.")
  }

  return output
}
