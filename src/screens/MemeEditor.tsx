import type { Card, MemeText } from '../backend/types'
import { MemeTools } from '../components/MemeTools'
import { Screen } from '../components/Shell'
import { ShareButtons } from '../components/ShareButtons'
import { Loaded, NotFound } from '../components/States'
import { useToast } from '../components/toast'
import { EMPTY_MEME, useDrafts } from '../hooks/drafts'
import { useAction, usePhoto, useViewer } from '../hooks/queries'
import { useLinkId } from '../hooks/useLinkId'
import { useMemeFile } from '../hooks/useMemeFile'
import { go, joinHref } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import { hasContent } from '../lib/layout'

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
  const file = useMemeFile({
    image: photo.image,
    name: photo.name,
    meme,
    photoId: useLinkId(photo),
    credit: photo.credit,
  })

  const publish = useAction((backend, text: MemeText) => backend.addMeme(photo.id, text), {
    done: t.meme.published,
    after: () => {
      setDraft(null)
      go(`/photo/${photo.id}`, { replace: true })
    },
  })
  const ready = () => {
    if (hasContent(meme)) return true
    toast(t.errors.text_required)
    return false
  }

  return (
    <>
      <MemeTools card={photo} meme={meme} onChange={(next) => setDraft({ photoId: photo.id, meme: next })} />
      <button
        type="button"
        className="cta"
        disabled={publish.isPending}
        onClick={() => {
          if (!ready()) return
          if (viewer?.nick) publish.mutate(meme)
          else location.assign(joinHref(`/photo/${photo.id}/meme`))
        }}
      >
        {t.meme.publish}
      </button>
      <ShareButtons {...file} ready={ready} />
    </>
  )
}
