import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { Part } from '../lib/layout'
import { ARROWS, placeOf } from '../lib/place'

const isArrow = (key: string): key is keyof typeof ARROWS => key in ARROWS

export type Editing = {
  selected: Part | null
  onSelect: (part: Part) => void
  onMove: (part: Part, x: number, y: number) => void
  onRemove: (part: Part) => void
}

type Props = {
  part: Part
  editing: Editing
  label: string
  className: string
  style?: CSSProperties
  children?: ReactNode
}

/** A text or sticker that follows the finger. The arrow keys and the buttons under the photo do the same. */
export function Movable({ part, editing, label, className, style, children }: Props) {
  // Where the element was held, so it does not jump under the finger.
  const hold = useRef<{ dx: number; dy: number; x: number; y: number; moved: boolean } | null>(null)

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    const { x, y } = placeOf(e.currentTarget)
    hold.current = { dx: x, dy: y, x: e.clientX, y: e.clientY, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
    editing.onSelect(part)
  }
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const h = hold.current
    if (!h || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    if (!h.moved && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 4) return
    h.moved = true
    const stage = e.currentTarget.closest('.stage')!.getBoundingClientRect()
    editing.onMove(
      part,
      h.dx + ((e.clientX - h.x) / stage.width) * 100,
      h.dy + ((e.clientY - h.y) / stage.height) * 100,
    )
  }
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (isArrow(e.key)) {
      e.preventDefault()
      const { x, y } = placeOf(e.currentTarget)
      const [dx, dy] = ARROWS[e.key]
      editing.onSelect(part)
      editing.onMove(part, x + dx, y + dy)
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      editing.onRemove(part)
    }
  }

  return (
    <button
      type="button"
      className={`${className} movable`}
      style={style}
      data-part={part}
      aria-label={label}
      aria-pressed={editing.selected === part}
      onPointerDown={down}
      onPointerMove={move}
      onLostPointerCapture={() => (hold.current = null)}
      onClick={() => editing.onSelect(part)}
      onKeyDown={key}
    >
      {children}
    </button>
  )
}
