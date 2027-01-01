import type { MemeText } from '../backend/types'
import { stickersOf } from './layout'
import { classicSize, wrapText } from './memeText'
import { createCanvas, toJpeg } from './picture'
import { STICKER_WIDTH, stickerUrl, type StickerName } from './stickers'

const WIDTH = 1080
const CAPTION_FONT = '"Baloo 2 Variable", "Trebuchet MS", sans-serif'
const CLASSIC_FONT = 'Anton, Impact, sans-serif'

/** Draws a finished meme. The proportions follow the styles in `picture.css`. */
export async function drawMeme(image: string, meme: MemeText | null, { watermark = '' } = {}): Promise<Blob> {
  const response = await fetch(image)
  if (!response.ok) throw new Error(`Picture responded with ${response.status}`)
  const stickers = meme ? stickersOf(meme) : []
  const [bitmap, drawings] = await Promise.all([
    createImageBitmap(await response.blob()),
    Promise.all(stickers.map((sticker) => loadSticker(sticker.name))),
    document.fonts.load(`100px ${CLASSIC_FONT}`, 'Zażółć'),
    document.fonts.load(`700 60px ${CAPTION_FONT}`, 'Zażółć'),
  ])
  const unit = WIDTH / 100
  const height = (bitmap.height / bitmap.width) * WIDTH
  const { context: probe } = createCanvas(1, 1)

  const caption = meme && meme.style !== 'classic' ? [meme.top, meme.bottom].filter(Boolean).join(' ') : ''
  const spot = meme?.layout?.top
  const size = spot?.size ?? 1
  const captionFont = `${meme?.style === 'bubble' ? 700 : 600} ${6.4 * unit}px ${CAPTION_FONT}`
  probe.font = captionFont
  // The bubble's padding grows with its text, the white strip's does not.
  const captionWidth = meme?.style === 'bubble' ? 84 / size - 9 : 92 / size
  const lines = wrapText(caption, captionWidth * unit, (t) => probe.measureText(t).width)
  const lineHeight = 7.6 * unit
  const strip = meme?.style === 'label' && lines.length ? lines.length * lineHeight * size + 7 * unit : 0

  const { canvas, context } = createCanvas(WIDTH, height + strip)
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, strip, WIDTH, height)
  bitmap.close()

  if (meme?.style === 'classic') {
    drawClassic(context, meme, 'top', unit, height)
    drawClassic(context, meme, 'bottom', unit, height)
  } else if (lines.length) {
    context.save()
    context.font = captionFont
    context.textBaseline = 'middle'
    if (meme?.style === 'bubble') {
      const width = Math.max(...lines.map((l) => context.measureText(l).width)) + 9 * unit
      const boxHeight = lines.length * lineHeight + 6 * unit
      if (spot) {
        context.translate(spot.x * unit - (width * size) / 2, (spot.y / 100) * height - (boxHeight * size) / 2)
      } else context.translate(6 * unit, 5 * unit)
      context.scale(size, size)
      drawBubble(context, width, boxHeight, unit)
      context.translate(4.5 * unit, 3 * unit)
    } else {
      context.translate(4 * unit, 3.5 * unit)
      context.scale(size, size)
    }
    context.fillStyle = '#111'
    lines.forEach((line, i) => context.fillText(line, 0, (i + 0.5) * lineHeight))
    context.restore()
  }

  stickers.forEach((sticker, i) => {
    const side = STICKER_WIDTH * sticker.size * unit
    context.save()
    context.translate(sticker.x * unit, strip + (sticker.y / 100) * height)
    context.rotate((sticker.turn * Math.PI) / 180)
    context.drawImage(drawings[i], -side / 2, -side / 2, side, side)
    context.restore()
  })

  if (watermark) drawWatermark(context, watermark, unit, canvas.width, strip, height)
  return toJpeg(canvas, 0.88)
}

async function loadSticker(name: StickerName) {
  const image = new Image()
  image.src = stickerUrl(name)
  await image.decode()
  return image
}

function drawBubble(context: CanvasRenderingContext2D, width: number, height: number, unit: number) {
  context.fillStyle = '#fff'
  context.beginPath()
  context.roundRect(0, 0, width, height, 5 * unit)
  context.fill()
  const tail = width * 0.28
  context.beginPath()
  context.moveTo(tail, height - 1)
  context.lineTo(tail + 6.4 * unit, height - 1)
  context.lineTo(tail, height + 6.4 * unit)
  context.fill()
}

function drawClassic(
  context: CanvasRenderingContext2D,
  meme: MemeText,
  edge: 'top' | 'bottom',
  unit: number,
  height: number,
) {
  const text = meme[edge]
  const spot = meme.layout?.[edge]
  const size = classicSize(text) * unit * (spot?.size ?? 1)
  const lineHeight = size * 1.12
  context.font = `${size}px ${CLASSIC_FONT}`
  const lines = wrapText(text.toUpperCase(), 92 * unit, (t) => context.measureText(t).width)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const block = lines.length * lineHeight
  const x = (spot?.x ?? 50) * unit
  let start = edge === 'top' ? 3 * unit : height - 3 * unit - block
  if (spot) start = (spot.y / 100) * height - block / 2
  else if (edge === 'top' && lines.length) {
    // Accents on capitals, as in "PRÓBA", rise above the line and must not be cut off.
    const rise = context.measureText(lines[0]).actualBoundingBoxAscent + size * 0.08 - lineHeight / 2
    start = Math.max(start, unit + rise)
  }
  context.lineJoin = 'round'
  context.lineWidth = size * 0.16
  context.strokeStyle = '#000'
  context.fillStyle = '#fff'
  lines.forEach((line, i) => {
    const y = start + (i + 0.5) * lineHeight
    context.strokeText(line, x, y)
    context.fillText(line, x, y)
  })
  context.textAlign = 'left'
}

/** Runs up the right edge, where it stays clear of every caption style. */
function drawWatermark(
  context: CanvasRenderingContext2D,
  text: string,
  unit: number,
  width: number,
  top: number,
  height: number,
) {
  context.save()
  context.translate(width - 2.4 * unit, top + height / 2)
  context.rotate(-Math.PI / 2)
  context.font = `700 ${3 * unit}px ${CAPTION_FONT}`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  // A long credit shrinks until it fits beside the photo.
  const fit = Math.min(1, (0.96 * height) / context.measureText(text).width)
  context.scale(fit, fit)
  context.lineWidth = 0.5 * unit
  context.strokeStyle = '#0008'
  context.fillStyle = '#fff'
  context.strokeText(text, 0, 0)
  context.fillText(text, 0, 0)
  context.restore()
}
