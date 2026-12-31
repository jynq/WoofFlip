import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useBackend } from '../backend'
import { AppError, type Backend, type Kind } from '../backend/types'
import { useI18n } from '../i18n'
import { useToast } from '../components/toast'

export function useViewer() {
  const backend = useBackend()
  return useQuery({ queryKey: ['viewer'], queryFn: () => backend.viewer() })
}

export function useDeck(kind: Kind | null) {
  const backend = useBackend()
  // Votes update the cached deck directly, so a card never comes back while someone is swiping.
  return useQuery({ queryKey: ['deck', kind], queryFn: () => backend.deck(kind), staleTime: 30 * 60_000 })
}

export function useRanking() {
  const backend = useBackend()
  return useQuery({ queryKey: ['content', 'ranking'], queryFn: () => backend.ranking() })
}

export function usePhoto(id: string) {
  const backend = useBackend()
  return useQuery({ queryKey: ['content', 'photo', id], queryFn: () => backend.photo(id) })
}

export function useMine(enabled = true) {
  const backend = useBackend()
  return useQuery({ queryKey: ['content', 'mine'], queryFn: () => backend.mine(), enabled })
}

export const errorCode = (error: unknown) => (error instanceof AppError ? error.code : 'unknown')

/** Runs a change, refreshes what is on screen and says how it went. */
export function useAction<T = void, R = void>(
  action: (backend: Backend, input: T) => Promise<R>,
  { done, after }: { done?: string | ((result: R) => string); after?: (result: R) => void } = {},
) {
  const backend = useBackend()
  const queries = useQueryClient()
  const toast = useToast()
  const { t } = useI18n()
  return useMutation({
    mutationFn: (input: T) => action(backend, input),
    onSuccess: async (result) => {
      // Leaving the screen first keeps it from asking for something that was just deleted.
      after?.(result)
      if (done) toast(typeof done === 'string' ? done : done(result))
      await queries.invalidateQueries()
    },
    onError: (error) => toast(t.errors[errorCode(error)]),
  })
}
