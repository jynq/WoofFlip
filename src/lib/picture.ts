import { AppError } from '../backend/types'

const MAX_SIDE = 1280
const MIN_SIDE = 320
const QUALITY = 0.82

export const toJpeg = (canvas: HTMLCanvasElement, quality = QUALITY) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new AppError('picture_unreadable'))), 'image/jpeg', quality),
  )

export function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const context = canvas.getContext('2d')
  if (!context) throw new AppError('picture_unreadable')
  return { canvas, context }
}

/** Fits the photo into 1280 px and redraws it, which also drops its location and other metadata. */
export async function preparePicture(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch((cause) => {
    throw new AppError('picture_unreadable', { cause })
  })
  try {
    if (Math.min(bitmap.width, bitmap.height) < MIN_SIDE) throw new AppError('picture_too_small')
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const { canvas, context } = createCanvas(bitmap.width * scale, bitmap.height * scale)
    // JPEG has no transparency; without this, clear areas would turn black.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await toJpeg(canvas)
  } finally {
    bitmap.close()
  }
}
