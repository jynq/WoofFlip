import { useEffect } from 'react'
import { MEME_STYLES, type Card, type MemeText } from '../backend/types'
import { Field, Segments } from '../components/fields'
import { Picture } from '../components/Picture'
import { Screen } from '../components/Shell'
import { Loaded, NotFound } from '../components/States'
import { useToast } from '../components/toast'
import { EMPTY_MEME, useDrafts } from '../hooks/drafts'
import { useAction, usePhoto, useViewer } from '../hooks/queries'
import { go, joinHref } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import { drawMeme, saveMeme } from '../lib/memePicture'

export function MemeEditor({ photoId }: { photoId: string }) {
  const { t } = useI18n()
  const query = usePhoto(photoId)
  return (
    <Screen title={t.meme.title} back={`/photo/${photoId}`}>
      <Loaded query={query}>
        {({ photo }) =>
          photo.sourceDeleted || photo.status !== 'live' ? (
            <NotFound />
          ) : photo.remixable ? (
            <Editor photo={photo} />
          ) : (
            <p className="panel note">{t.photo.remixesOff}</p>
          )
        }
      </Loaded>
    </Screen>
  )
}

function Editor({ photo }: { photo: Card }) {
  const { t } = useI18n()
  const toast = useToast()
  const viewer = useViewer().data
  const { meme: draft, setMeme: setDraft } = useDrafts()
  const meme = draft?.photoId === photo.id ? draft.meme : EMPTY_MEME
  const change = (part: Partial<MemeText>) => setDraft({ photoId: photo.id, meme: { ...meme, ...part } })
  const hasText = (meme.top + meme.bottom).trim() !== ''
  const classic = meme.style === 'classic'

  useEffect(() => {
    void document.fonts?.load('20px Anton')
  }, [])

  const publish = useAction((backend, text: MemeText) => backend.addMeme(photo.id, text), {
    done: t.meme.published,
    after: () => {
      setDraft(null)
      go(`/photo/${photo.id}`, { replace: true })
    },
  })
  const save = useAction(async (_, text: MemeText) =>
    saveMeme(await drawMeme(photo.image, text, { watermark: true }), photo.name),
  )
  const withText = (action: () => void) => () => (hasText ? action() : toast(t.errors.text_required))

  return (
    <>
      <Picture card={photo} meme={meme} className="hero" eager />
      <Segments
        label={t.meme.style}
        options={MEME_STYLES}
        names={t.meme.styles}
        value={meme.style}
        onChange={(style) => change({ style })}
      />
      <Field
        id="meme-top"
        label={classic ? t.meme.top : t.meme.text}
        value={meme.top}
        maxLength={60}
        onChange={(top) => change({ top })}
      />
      <Field
        id="meme-bottom"
        label={classic ? t.meme.bottom : t.meme.text2}
        value={meme.bottom}
        maxLength={60}
        onChange={(bottom) => change({ bottom })}
      />
      <div className="ideas" role="group" aria-label={t.meme.ideas}>
        {t.meme.ideaList.map(([top, bottom]) => (
          <button key={top} type="button" onClick={() => change({ top, bottom })}>
            {top} {bottom}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="cta"
        disabled={publish.isPending}
        onClick={withText(() => {
          if (viewer?.nick) publish.mutate(meme)
          else location.assign(joinHref(`/photo/${photo.id}/meme`))
        })}
      >
        {t.meme.publish}
      </button>
      <button type="button" className="ghost" disabled={save.isPending} onClick={withText(() => save.mutate(meme))}>
        {t.meme.save}
      </button>
    </>
  )
}
