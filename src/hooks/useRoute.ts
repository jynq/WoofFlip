import { useSyncExternalStore } from 'react'

/** Routes live in the hash, because GitHub Pages serves a single file. */
export type Route = { path: string[]; next: string | null }

export const href = (path: string) => `#${path}`
export const signInHref = (next = '/') => href(`/sign-in?next=${encodeURIComponent(next)}`)
export const joinHref = (next: string) => href(`/join?next=${encodeURIComponent(next)}`)

export function go(path: string, { replace = false } = {}) {
  if (replace) location.replace(href(path))
  else location.hash = path
}

export function parseHash(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  const next = new URLSearchParams(query).get('next')
  return { path: path.split('/').filter(Boolean), next: next?.startsWith('/') ? next : null }
}

const subscribe = (callback: () => void) => {
  addEventListener('hashchange', callback)
  return () => removeEventListener('hashchange', callback)
}

export const useRoute = () => parseHash(useSyncExternalStore(subscribe, () => location.hash))
