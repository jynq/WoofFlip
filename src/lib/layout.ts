import type { MemeLayout, MemeText, Spot, Sticker } from '../backend/types'
import { isSticker, MAX_STICKERS, type StickerName } from './stickers'

/** What can be picked up in the editor: a text or the sticker with this number. */
export type Part = 'top' | 'bottom' | number

export const SIZES = { text: { min: 0.5, max: 2 }, sticker: { min: 0.3, max: 3 } }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const tidy = (value: number) => Math.round(value * 100) / 100

export const hasContent = (meme: MemeText) =>
  (meme.top + meme.bottom).trim() !== '' || (meme.layout?.stickers?.length ?? 0) > 0

/** True when something has a place of its own, so the photo must be shown whole. */
export const isPlaced = ({ layout }: MemeText) => Boolean(layout?.top || layout?.bottom || layout?.stickers?.length)

/** Stickers this version can draw. A newer one may have saved others. */
export const stickersOf = (meme: MemeText) => (meme.layout?.stickers ?? []).filter((s) => isSticker(s.name))

export const partOf = (meme: MemeText, part: Part): Spot | Sticker | undefined =>
  typeof part === 'number' ? stickersOf(meme)[part] : meme.layout?.[part]

export function changePart(meme: MemeText, part: Part, change: Spot | Sticker): MemeText {
  const { min, max } = typeof part === 'number' ? SIZES.sticker : SIZES.text
  const spot = {
    ...change,
    x: tidy(clamp(change.x, 0, 100)),
    y: tidy(clamp(change.y, 0, 100)),
    size: tidy(clamp(change.size, min, max)),
  }
  const layout: MemeLayout = { ...meme.layout }
  if (typeof part === 'number') layout.stickers = stickersOf(meme).map((s, i) => (i === part ? { ...s, ...spot } : s))
  else layout[part] = spot
  return { ...meme, layout }
}

export function addSticker(meme: MemeText, name: StickerName): MemeText {
  const stickers = stickersOf(meme)
  if (stickers.length >= MAX_STICKERS) return meme
  // Each new one lands a little lower, so two of the same kind do not hide each other.
  const sticker = { name, x: 50, y: 35 + ((stickers.length * 8) % 40), size: 1, turn: 0 }
  return { ...meme, layout: { ...meme.layout, stickers: [...stickers, sticker] } }
}

export const removeSticker = (meme: MemeText, index: number): MemeText => ({
  ...meme,
  layout: { ...meme.layout, stickers: stickersOf(meme).filter((_, i) => i !== index) },
})

/** Puts a text back where its style has it. */
export function resetText(meme: MemeText, part: 'top' | 'bottom'): MemeText {
  const { [part]: _, ...layout } = meme.layout ?? {}
  return { ...meme, layout }
}

/** A changed style places its text differently, so old spots would be wrong. */
export const changeStyle = (meme: MemeText, style: MemeText['style']): MemeText => ({
  ...meme,
  style,
  layout: { stickers: stickersOf(meme) },
})
