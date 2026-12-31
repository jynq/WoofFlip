import { useImperativeHandle, useRef, type PointerEvent, type ReactNode, type Ref } from 'react'

const SWIPE_PX = 90
const FLICK_PX_PER_MS = 0.5
const TAP_PX = 6

export type SwipeHandle = { fly: (liked: boolean) => void }
type Props = { onVote: (liked: boolean) => void; onTap: () => void; children: ReactNode; ref?: Ref<SwipeHandle> }

/** A card that follows the finger. Every swipe also has a button on screen, so nothing depends on the gesture. */
export function SwipeCard({ onVote, onTap, children, ref }: Props) {
  const card = useRef<HTMLElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; at: number; dx: number; moved: boolean } | null>(null)
  const leaving = useRef(false)

  const paint = (dx: number) => {
    const style = card.current!.style
    style.transform = dx ? `translateX(${dx}px) rotate(${dx / 22}deg)` : ''
    style.setProperty('--yes', String(Math.min(1, Math.max(0, dx / SWIPE_PX))))
    style.setProperty('--no', String(Math.min(1, Math.max(0, -dx / SWIPE_PX))))
  }

  const fly = (liked: boolean) => {
    const element = card.current
    if (!element || leaving.current) return
    leaving.current = true
    if (!element.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return onVote(liked)
    element.style.setProperty(liked ? '--yes' : '--no', '1')
    const side = liked ? 1 : -1
    element
      .animate(
        [
          { transform: element.style.transform || 'none' },
          { transform: `translateX(${side * 130}%) rotate(${side * 16}deg)` },
        ],
        { duration: 240, easing: 'ease-in', fill: 'forwards' },
      )
      .finished.then(
        () => onVote(liked),
        () => {},
      )
  }
  useImperativeHandle(ref, () => ({ fly }))

  const start = (e: PointerEvent) => {
    if (e.button !== 0 || leaving.current || drag.current) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, dx: 0, moved: false }
    card.current!.style.transition = 'none'
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    d.dx = e.clientX - d.x
    if (!d.moved && Math.hypot(d.dx, e.clientY - d.y) > TAP_PX) {
      d.moved = true
      card.current!.setPointerCapture(e.pointerId)
    }
    if (d.moved) paint(d.dx)
  }
  const end = (e: PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    const flick = Math.abs(d.dx) > 30 && Math.abs(d.dx) / Math.max(1, e.timeStamp - d.at) > FLICK_PX_PER_MS
    if (e.type === 'pointerup' && d.moved && (Math.abs(d.dx) > SWIPE_PX || flick)) return fly(d.dx > 0)
    card.current!.style.transition = ''
    paint(0)
    if (e.type === 'pointerup' && !d.moved) onTap()
  }

  return (
    <article
      ref={card}
      className="card swipe"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {children}
    </article>
  )
}
