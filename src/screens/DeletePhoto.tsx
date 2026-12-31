import { useState } from 'react'
import type { PhotoDetails } from '../backend/types'
import { MemeChoice } from '../components/MemeChoice'
import { Picture } from '../components/Picture'
import { Screen } from '../components/Shell'
import { Loaded, NotFound } from '../components/States'
import { useAction, usePhoto } from '../hooks/queries'
import { go, href } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import { finishMemes } from '../lib/keep'

export function DeletePhoto({ id }: { id: string }) {
  const { t } = useI18n()
  const query = usePhoto(id)
  return (
    <Screen title={t.remove.title} tab="me" back="/me">
      <Loaded query={query}>
        {(details) => (details.photo.mine && !details.photo.sourceDeleted ? <Confirm {...details} /> : <NotFound />)}
      </Loaded>
    </Screen>
  )
}

function Confirm({ photo, memes }: PhotoDetails) {
  const { t } = useI18n()
  const [keep, setKeep] = useState(false)
  const count = photo.remixes
  const remove = useAction(
    async (backend, keepMemes: boolean) => backend.deletePhoto(photo.id, keepMemes ? await finishMemes(memes) : null),
    {
      done: keep ? t.remove.doneKept : count ? t.remove.doneAll : t.remove.done,
      after: () => go('/me', { replace: true }),
    },
  )
  return (
    <>
      <div className="strip">
        <Picture card={photo} />
        {memes.slice(0, 3).map((meme) => (
          <Picture key={meme.id} card={meme} />
        ))}
      </div>
      <p>
        {count ? t.remove.made(count) : t.remove.none} {photo.petWet && t.remove.petWet}
      </p>
      {count > 0 && photo.status === 'live' && <MemeChoice keep={keep} onChange={setKeep} />}
      <p className="small">{t.remove.noUndo}</p>
      <button type="button" className="cta" disabled={remove.isPending} onClick={() => remove.mutate(keep)}>
        {t.remove.submit}
      </button>
      <a className="ghost" href={href('/me')}>
        {t.ui.cancel}
      </a>
    </>
  )
}
