import type { ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { errorCode } from '../hooks/queries'
import { href } from '../hooks/useRoute'
import { useI18n } from '../i18n'

/** Shows the loading and error states of a query, and its content once it is there. */
export function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  const { t } = useI18n()
  if (query.data !== undefined) return children(query.data)
  if (query.isError) {
    if (errorCode(query.error) === 'not_found') return <NotFound />
    return (
      <div className="empty" role="alert">
        <p>{t.errors[errorCode(query.error)]}</p>
        <button type="button" className="ghost" onClick={() => query.refetch()}>
          {t.ui.retry}
        </button>
      </div>
    )
  }
  return (
    <p className="empty" role="status">
      {t.ui.loading}
    </p>
  )
}

export function NotFound() {
  const { t } = useI18n()
  return (
    <div className="empty">
      <h2>{t.notFound.title}</h2>
      <p>{t.notFound.text}</p>
      <a className="cta" href={href('/')}>
        {t.notFound.home}
      </a>
    </div>
  )
}
