import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

export type Theme = 'light' | 'dark'
const STORAGE_KEY = 'woofflip-theme'
const REVEAL_MS = 450
const THEME_COLOR: Record<Theme, string> = { light: '#ffd02e', dark: '#241a08' }
const listeners = new Set<() => void>()

const subscribe = (callback: () => void) => {
  listeners.add(callback)
  return () => listeners.delete(callback)
}
// The inline script in index.html sets the attribute before the first paint.
const getTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEME_COLOR[theme])
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {}
  listeners.forEach((listener) => listener())
}

export type Point = { x: number; y: number }

export function toggleTheme({ x, y }: Point) {
  const update = () => applyTheme(getTheme() === 'dark' ? 'light' : 'dark')
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update()

  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  document
    .startViewTransition(() => flushSync(update))
    .ready.then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: REVEAL_MS, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    // The browser may skip the animation, for example in a background tab. The theme has changed anyway.
    .catch(() => {})
}

export const useTheme = () => useSyncExternalStore(subscribe, getTheme)
