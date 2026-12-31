import { MemeTools } from '../components/MemeTools'
import { PhotoPicker } from '../components/PhotoPicker'
import { Screen } from '../components/Shell'
import { ShareButtons } from '../components/ShareButtons'
import { useToast } from '../components/toast'
import { EMPTY_MEME, EMPTY_PHOTO, useDrafts } from '../hooks/drafts'
import { useMemeFile } from '../hooks/useMemeFile'
import { go } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import { hasContent } from '../lib/layout'

/** A meme from someone's own photo. Nothing here talks to the server, so it needs no account. */
export function QuickMeme() {
  const { t } = useI18n()
  const toast = useToast()
  const { quick, setQuick, setPhoto } = useDrafts()
  const meme = quick?.meme ?? EMPTY_MEME
  const card = { image: quick?.preview ?? '', name: t.quick.photo, description: '' }
  const file = useMemeFile({ ...card, meme, photoId: null })

  const pick = (picture: Blob) => {
    if (quick) URL.revokeObjectURL(quick.preview)
    setQuick({ picture, preview: URL.createObjectURL(picture), meme })
  }
  const addToApp = () => {
    if (!quick) return
    setPhoto((old) => {
      if (old.preview) URL.revokeObjectURL(old.preview)
      // Its own address, because each screen gives its address back separately.
      return { ...EMPTY_PHOTO, picture: quick.picture, preview: URL.createObjectURL(quick.picture) }
    })
    go('/add')
  }

  return (
    <Screen title={t.quick.title} back="/">
      <p>{t.quick.text}</p>
      {quick ? (
        <>
          <MemeTools card={card} meme={meme} onChange={(next) => setQuick({ ...quick, meme: next })} />
          <ShareButtons
            {...file}
            main
            ready={() => {
              if (hasContent(meme)) return true
              toast(t.errors.text_required)
              return false
            }}
          />
          <PhotoPicker onPick={pick} className="link">
            {t.add.pickOther}
          </PhotoPicker>
          <button type="button" className="link" onClick={addToApp}>
            {t.quick.add}
          </button>
        </>
      ) : (
        <div className="picker">
          <PhotoPicker onPick={pick} />
        </div>
      )}
    </Screen>
  )
}
