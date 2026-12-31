import { createContext, useContext } from 'react'
import type { Lang } from '../i18n'
import type { Backend } from './types'

/** Only one of the two is ever downloaded. */
export async function createBackend(): Promise<Backend> {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env
  if (url && key) return (await import('./supabase')).createSupabaseBackend(url, key)
  return (await import('./demo/demo')).createDemoBackend(() => document.documentElement.lang as Lang)
}

export const BackendContext = createContext<Backend | null>(null)

export function useBackend() {
  const backend = useContext(BackendContext)
  if (!backend) throw new Error('BackendContext is missing')
  return backend
}
