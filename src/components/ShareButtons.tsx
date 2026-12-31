import type { useMemeFile } from '../hooks/useMemeFile'
import { useI18n } from '../i18n'
import { canSharePictures } from '../lib/share'

type Props = ReturnType<typeof useMemeFile> & {
  /** Returns false, and says why, when there is nothing to share yet. */
  ready: () => boolean
  main?: boolean
}

export function ShareButtons({ save, share, copyLink, ready, main = false }: Props) {
  const { t } = useI18n()
  const sheet = canSharePictures()
  const saveButton = (style: string) => (
    <button type="button" className={style} disabled={save.isPending} onClick={() => ready() && save.mutate()}>
      {t.share.save}
    </button>
  )
  return (
    <>
      {sheet ? (
        <button
          type="button"
          className={main ? 'cta' : 'ghost'}
          disabled={share.isPending}
          onClick={() => ready() && share.mutate()}
        >
          {t.share.share}
        </button>
      ) : (
        saveButton(main ? 'cta' : 'ghost')
      )}
      {sheet ? (
        saveButton('ghost')
      ) : (
        <button type="button" className="ghost" onClick={() => void copyLink()}>
          {t.share.copy}
        </button>
      )}
    </>
  )
}
