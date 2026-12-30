export const ALLOWED_PORTFOLIO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export const MAX_PORTFOLIO_INPUT_BYTES = 10 * 1024 * 1024
export const MAX_PORTFOLIO_OUTPUT_BYTES = 2 * 1024 * 1024

export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge = 1280
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(Number(width) || 1))
  const safeH = Math.max(1, Math.round(Number(height) || 1))
  const safeMax = Math.max(1, Math.round(maxEdge))
  const longest = Math.max(safeW, safeH)
  if (longest <= safeMax) {
    return { width: safeW, height: safeH }
  }
  const scale = safeMax / longest
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  }
}

export function validatePortfolioFileMeta(
  mimeType: string,
  sizeBytes: number
): { ok: true } | { ok: false; code: 'INVALID_MIME' | 'FILE_TOO_LARGE' } {
  if (!(ALLOWED_PORTFOLIO_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return { ok: false, code: 'INVALID_MIME' }
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_PORTFOLIO_INPUT_BYTES) {
    return { ok: false, code: 'FILE_TOO_LARGE' }
  }
  return { ok: true }
}

export function isSafePortfolioImageUrl(url?: string | null): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function validateMasterReviewInput(
  rating: number,
  comment: string,
  authorId: string,
  masterAuthorId?: string | null
):
  | { ok: true; rating: number; comment: string }
  | { ok: false; code: 'SELF_REVIEW' | 'INVALID_RATING' | 'COMMENT_TOO_SHORT' | 'COMMENT_TOO_LONG' } {
  if (masterAuthorId && authorId && masterAuthorId === authorId) {
    return { ok: false, code: 'SELF_REVIEW' }
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, code: 'INVALID_RATING' }
  }
  const trimmed = comment.trim()
  if (trimmed.length < 5) {
    return { ok: false, code: 'COMMENT_TOO_SHORT' }
  }
  if (trimmed.length > 800) {
    return { ok: false, code: 'COMMENT_TOO_LONG' }
  }
  return { ok: true, rating, comment: trimmed }
}

type DecodedImage = {
  source: CanvasImageSource
  width: number
  height: number
  cleanup: () => void
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      }
    } catch {
      // Fall back to HTMLImageElement
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'))
      el.src = objectUrl
    })
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    }
  } catch (err) {
    URL.revokeObjectURL(objectUrl)
    throw err
  }
}

async function encodeCanvas(
  canvas: HTMLCanvasElement,
  mime: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality)
  })
}

async function renderAndEncode(
  decoded: DecodedImage,
  maxEdge: number,
  quality: number
): Promise<{ blob: Blob; contentType: 'image/webp' | 'image/jpeg'; ext: 'webp' | 'jpg' }> {
  const { width, height } = computeScaledDimensions(decoded.width, decoded.height, maxEdge)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('CANVAS_UNAVAILABLE')
  }
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(decoded.source, 0, 0, width, height)

  const webpBlob = await encodeCanvas(canvas, 'image/webp', quality)
  if (webpBlob && webpBlob.type === 'image/webp') {
    return { blob: webpBlob, contentType: 'image/webp', ext: 'webp' }
  }
  const jpgBlob = await encodeCanvas(canvas, 'image/jpeg', quality)
  if (!jpgBlob) {
    throw new Error('IMAGE_ENCODE_FAILED')
  }
  return { blob: jpgBlob, contentType: 'image/jpeg', ext: 'jpg' }
}

export async function compressImageFile(
  file: File,
  maxEdge = 1280,
  quality = 0.82
): Promise<{ blob: Blob; contentType: 'image/webp' | 'image/jpeg'; ext: 'webp' | 'jpg' }> {
  const metaCheck = validatePortfolioFileMeta(file.type, file.size)
  if (!metaCheck.ok) {
    throw new Error(metaCheck.code)
  }

  const decoded = await decodeImage(file)
  try {
    let result = await renderAndEncode(decoded, maxEdge, quality)
    if (result.blob.size > MAX_PORTFOLIO_OUTPUT_BYTES) {
      result = await renderAndEncode(decoded, 1024, 0.65)
    }
    if (result.blob.size > MAX_PORTFOLIO_OUTPUT_BYTES) {
      throw new Error('FILE_TOO_LARGE')
    }
    return result
  } finally {
    decoded.cleanup()
  }
}
