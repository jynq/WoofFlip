import type { MemeText } from '../backend/types'
import { classicSize, wrapText } from './memeText'
import { createCanvas, toJpeg } from './picture'

const WIDTH = 1080
const CAPTION_FONT = '"Baloo 2 Variable", "Trebuchet MS", sans-serif'
const CLASSIC_FONT = 'Anton, Impact, sans-serif'

/** Draws a finished meme. The proportions follow the styles in `picture.css`. */
export async function drawMeme(image: string, meme: MemeText | null, { watermark = false } = {}): Promise<Blob> {
  const response = await fetch(image)
  if (!response.ok) throw new Error(`Picture responded with ${response.status}`)
  const [bitmap] = await Promise.all([
    createImageBitmap(await response.blob()),
    document.fonts.load(`100px ${CLASSIC_FONT}`, 'Zażółć'),
    document.fonts.load(`700 60px ${CAPTION_FONT}`, 'Zażółć'),
  ])
  const unit = WIDTH / 100
  const height = (bitmap.height / bitmap.width) * WIDTH
  const { context: probe } = createCanvas(1, 1)

  const caption = meme ? [meme.top, meme.bottom].filter(Boolean).join(' ') : ''
  const captionFont = `${meme?.style === 'bubble' ? 700 : 600} ${6.4 * unit}px ${CAPTION_FONT}`
  probe.font = captionFont
  const captionWidth = meme?.style === 'bubble' ? 75 * unit : 92 * unit
  const lines =
    meme && meme.style !== 'classic' ? wrapText(caption, captionWidth, (t) => probe.measureText(t).width) : []
  const lineHeight = 7.6 * unit
  const strip = meme?.style === 'label' ? lines.length * lineHeight + 7 * unit : 0

  const { canvas, context } = createCanvas(WIDTH, height + strip)
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, strip, WIDTH, height)
  bitmap.close()

  if (meme?.style === 'classic') {
    drawClassic(context, meme.top, 'top', unit, canvas.height)
    drawClassic(context, meme.bottom, 'bottom', unit, canvas.height)
  } else if (meme) {
    context.font = captionFont
    context.textBaseline = 'middle'
    let [x, y] = [4 * unit, 3.5 * unit]
    if (meme.style === 'bubble') {
      const width = Math.max(...lines.map((l) => context.measureText(l).width)) + 9 * unit
      const boxHeight = lines.length * lineHeight + 6 * unit
      ;[x, y] = [6 * unit, 5 * unit]
      context.fillStyle = '#fff'
      context.beginPath()
      context.roundRect(x, y, width, boxHeight, 5 * unit)
      context.fill()
      const tail = x + width * 0.28
      context.beginPath()
      context.moveTo(tail, y + boxHeight - 1)
      context.lineTo(tail + 6.4 * unit, y + boxHeight - 1)
      context.lineTo(tail, y + boxHeight + 6.4 * unit)
      context.fill()
      ;[x, y] = [x + 4.5 * unit, y + 3 * unit]
    }
    context.fillStyle = '#111'
    lines.forEach((line, i) => context.fillText(line, x, y + (i + 0.5) * lineHeight))
  }

  if (watermark) drawWatermark(context, unit, canvas.width, strip + height / 2)
  return toJpeg(canvas, 0.88)
}

function drawClassic(
  context: CanvasRenderingContext2D,
  text: string,
  edge: 'top' | 'bottom',
  unit: number,
  canvasHeight: number,
) {
  const upper = text.toUpperCase()
  const size = classicSize(text) * unit
  const lineHeight = size * 1.12
  context.font = `${size}px ${CLASSIC_FONT}`
  const lines = wrapText(upper, 92 * unit, (t) => context.measureText(t).width)
  const start = edge === 'top' ? 3 * unit : canvasHeight - 3 * unit - lines.length * lineHeight
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  context.lineWidth = size * 0.16
  context.strokeStyle = '#000'
  context.fillStyle = '#fff'
  lines.forEach((line, i) => {
    const y = start + (i + 0.5) * lineHeight
    context.strokeText(line, 50 * unit, y)
    context.fillText(line, 50 * unit, y)
  })
  context.textAlign = 'left'
}

/** Runs up the right edge, where it stays clear of every caption style. */
function drawWatermark(context: CanvasRenderingContext2D, unit: number, width: number, middle: number) {
  context.save()
  context.translate(width - 2.4 * unit, middle)
  context.rotate(-Math.PI / 2)
  context.font = `700 ${3 * unit}px ${CAPTION_FONT}`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  context.lineWidth = 0.5 * unit
  context.strokeStyle = '#0008'
  context.fillStyle = '#fff'
  context.strokeText('WoofFlip', 0, 0)
  context.fillText('WoofFlip', 0, 0)
  context.restore()
}

/** Uses the system share sheet on phones and a plain download elsewhere. */
export async function saveMeme(picture: Blob, name: string) {
  const slug = name
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .toLowerCase()
  const file = new File([picture], `woofflip-${slug}.jpg`, { type: 'image/jpeg' })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
