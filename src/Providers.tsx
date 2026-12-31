import { useMemo, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BackendContext } from './backend'
import type { Backend } from './backend/types'
import { ToastProvider } from './components/ToastProvider'
import { DraftsContext, EMPTY_PHOTO, type MemeDraft, type QuickDraft } from './hooks/drafts'
import { I18nContext, LOCALES, saveLang, type Lang } from './i18n'

type Props = { children: ReactNode; backend: Backend; initialLang: Lang }

export function Providers({ children, backend, initialLang }: Props) {
  const [lang, setLang] = useState(initialLang)
  const [queries] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 15_000 } } }),
  )
  const [photo, setPhoto] = useState(EMPTY_PHOTO)
  const [meme, setMeme] = useState<MemeDraft | null>(null)
  const [quick, setQuick] = useState<QuickDraft | null>(null)

  const i18n = useMemo(
    () => ({
      lang,
      t: LOCALES[lang],
      setLang: (next: Lang) => {
        document.documentElement.lang = next
        saveLang(next)
        setLang(next)
        // Sample texts in the demo come in both languages.
        if (backend.demo) void queries.invalidateQueries()
      },
    }),
    [lang, backend, queries],
  )
  const drafts = useMemo(() => ({ photo, setPhoto, meme, setMeme, quick, setQuick }), [photo, meme, quick])

  return (
    <QueryClientProvider client={queries}>
      <I18nContext.Provider value={i18n}>
        <BackendContext.Provider value={backend}>
          <DraftsContext.Provider value={drafts}>
            <ToastProvider>{children}</ToastProvider>
          </DraftsContext.Provider>
        </BackendContext.Provider>
      </I18nContext.Provider>
    </QueryClientProvider>
  )
}
