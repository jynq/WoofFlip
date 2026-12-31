import { createContext, useContext } from 'react'
import type { Lang } from '../i18n'
import { SESSION_KEY } from './session'
import type { Backend } from './types'

const settings = () => {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env
  return url && key ? { url, key } : null
}

/** False in a build without a server, which is only ever the demo. */
export const hasServer = () => settings() !== null

/** The full version is for invited people. Everyone else gets the demo. */
export function wantsServer() {
  if (!hasServer()) return false
  return localStorage.getItem(SESSION_KEY) !== null || /^#(invite=|recovery=|\/sign-in\b)/.test(location.hash)
}

/** Only one of the two is ever downloaded. */
export async function createBackend(): Promise<Backend> {
  const server = settings()
  if (server && wantsServer()) return (await import('./supabase')).createSupabaseBackend(server.url, server.key)
  return (await import('./demo/demo')).createDemoBackend(() => document.documentElement.lang as Lang)
}

export const BackendContext = createContext<Backend | null>(null)

export function useBackend() {
  const backend = useContext(BackendContext)
  if (!backend) throw new Error('BackendContext is missing')
  return backend
}
