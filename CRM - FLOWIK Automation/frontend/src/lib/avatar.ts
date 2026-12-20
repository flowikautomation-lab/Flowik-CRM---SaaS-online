export const MAX_AUTH_AVATAR_URL_LENGTH = 512

/**
 * Returns a safe HTTP(S) URL for Supabase Auth `user_metadata.avatar_url`, or `null`
 * if the value is empty, a `data:` URI (which inflates JWT cookies and breaks HTTP
 * header limits on proxies like Cloudflare), non-HTTP(S), or longer than 512 chars.
 */
export function sanitizeAvatarForAuthMetadata(
  avatarUrl: string | null | undefined,
): string | null {
  if (typeof avatarUrl !== 'string') return null
  const trimmed = avatarUrl.trim()
  if (!trimmed) return null
  if (/^data:/i.test(trimmed)) return null
  if (!/^https?:\/\//i.test(trimmed)) return null
  if (trimmed.length > MAX_AUTH_AVATAR_URL_LENGTH) return null
  return trimmed
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Falha ao ler imagem.'))
      }
    }
    reader.onerror = () => reject(new Error('Falha ao ler imagem.'))
    reader.readAsDataURL(file)
  })
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Falha ao carregar imagem.'))
    img.src = src
  })
}

/**
 * Resizes and compresses an uploaded avatar image proportionally to fit inside
 * `maxSize x maxSize` and encodes it as WebP (with JPEG fallback) so profile photos
 * stored in `public.profiles.avatar_url` stay compact. Falls back to raw FileReader
 * data URL if canvas/DOM image APIs are unavailable.
 */
export async function compressAvatarFile(
  file: File,
  maxSize = 256,
  quality = 0.82,
): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return readFileAsDataUrl(file)
  }

  let objectUrl: string | null = null
  try {
    let source: CanvasImageSource
    let width: number
    let height: number
    let cleanup: (() => void) | undefined

    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file)
      source = bitmap
      width = bitmap.width
      height = bitmap.height
      cleanup = () => bitmap.close()
    } else {
      objectUrl = URL.createObjectURL(file)
      const img = await loadImageElement(objectUrl)
      source = img
      width = img.naturalWidth || img.width
      height = img.naturalHeight || img.height
    }

    try {
      if (!width || !height) {
        return await readFileAsDataUrl(file)
      }

      const scale = Math.min(1, maxSize / Math.max(width, height))
      const targetWidth = Math.max(1, Math.round(width * scale))
      const targetHeight = Math.max(1, Math.round(height * scale))

      const canvas = document.createElement('canvas')
      canvas.width = targetWidth
      canvas.height = targetHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        return await readFileAsDataUrl(file)
      }

      ctx.drawImage(source, 0, 0, targetWidth, targetHeight)

      const webpDataUrl = canvas.toDataURL('image/webp', quality)
      if (webpDataUrl.startsWith('data:image/webp')) {
        return webpDataUrl
      }
      return canvas.toDataURL('image/jpeg', quality)
    } finally {
      cleanup?.()
    }
  } catch {
    return readFileAsDataUrl(file)
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl)
    }
  }
}
