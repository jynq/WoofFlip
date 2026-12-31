/**
 * Every sticker is a small drawing in a 100 by 100 box, used both on screen and in the finished picture.
 * To add one, draw it here and name it in the translations. The database accepts any short lower-case name.
 */
const DRAWINGS = {
  shades:
    '<path d="M3 36h94v9h-4c-1 16-9 25-22 25-12 0-19-8-21-22-2 14-9 22-21 22C16 70 8 61 7 45H3Z" fill="#111"/><path d="M15 45h11L17 59c-2-4-2-9-2-14ZM58 45h11L60 59c-2-4-2-9-2-14Z" fill="#fff" opacity=".55"/>',
  glasses:
    '<g fill="#fff" fill-opacity=".28" stroke="#111" stroke-width="6"><circle cx="27" cy="50" r="19"/><circle cx="73" cy="50" r="19"/><path d="M46 48c2-4 6-4 8 0" fill="none"/></g>',
  crown:
    '<path d="M10 80 5 30l24 20 21-34 21 34 24-20-5 50Z" fill="#ffc31f" stroke="#8a5200" stroke-width="4" stroke-linejoin="round"/><path d="M11 70h78" stroke="#8a5200" stroke-width="4"/><g fill="#e8283f" stroke="#8a5200" stroke-width="3"><circle cx="50" cy="56" r="6"/><circle cx="27" cy="60" r="4"/><circle cx="73" cy="60" r="4"/></g>',
  party:
    '<path d="M50 14 80 86c-18 8-42 8-60 0Z" fill="#2f7de1" stroke="#123a70" stroke-width="4" stroke-linejoin="round"/><path d="m41 36 22 9M33 56l38 15" stroke="#ffd02e" stroke-width="7"/><circle cx="50" cy="13" r="9" fill="#e8283f" stroke="#7c0f1f" stroke-width="3"/>',
  bow: '<g fill="#e8283f" stroke="#7c0f1f" stroke-width="4" stroke-linejoin="round"><path d="M50 50C36 28 18 24 8 28c-4 14-4 30 0 44 10 4 28 0 42-22Z"/><path d="M50 50c14-22 32-26 42-22 4 14 4 30 0 44-10 4-28 0-42-22Z"/><rect x="40" y="38" width="20" height="24" rx="7"/></g>',
  moustache:
    '<path d="M50 44c-8-10-22-10-28 0-5 8-12 9-19 3 1 16 14 24 27 21 9-2 16-7 20-13 4 6 11 11 20 13 13 3 26-5 27-21-7 6-14 5-19-3-6-10-20-10-28 0Z" fill="#2b1708"/>',
} as const

export type StickerName = keyof typeof DRAWINGS
export const STICKERS = Object.keys(DRAWINGS) as StickerName[]
export const MAX_STICKERS = 8
/** Width of a sticker of size 1, in percent of the photo. */
export const STICKER_WIDTH = 34

export const isSticker = (name: string): name is StickerName => Object.hasOwn(DRAWINGS, name)

export const stickerUrl = (name: StickerName) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="400" height="400">${DRAWINGS[name]}</svg>`,
  )}`
