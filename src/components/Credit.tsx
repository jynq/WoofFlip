import type { Credit as CreditData } from '../backend/types'
import { useI18n } from '../i18n'
import { LICENCES } from '../lib/licence'

/** Names the person who took a starter photo, as its licence asks. */
export function Credit({ credit }: { credit: CreditData }) {
  const { t } = useI18n()
  const licence = LICENCES[credit.licence]
  return (
    <>
      {t.photo.credit} <a href={credit.url}>{credit.author}</a>, <a href={licence.url}>{licence.name}</a>{' '}
      {t.photo.creditChanges}
    </>
  )
}
