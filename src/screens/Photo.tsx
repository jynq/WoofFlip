import { useState } from 'react'
import type { Card, PhotoDetails } from '../backend/types'
import { Icon } from '../components/Icon'
import { Picture } from '../components/Picture'
import { ReportDialog } from '../components/ReportDialog'
import { Screen } from '../components/Shell'
import { Loaded } from '../components/States'
import { useAction, usePhoto } from '../hooks/queries'
import { go, href } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import { drawMeme, saveMeme } from '../lib/memePicture'

export function Photo({ id }: { id: string }) {
  const query = usePhoto(id)
  return (
    <Screen title={query.data?.photo.name ?? 'WoofFlip'} back="/">
      <Loaded query={query}>{(details) => <Details {...details} />}</Loaded>
    </Screen>
  )
}

function Details({ photo, memes }: PhotoDetails) {
  const { t } = useI18n()
  const [reported, setReported] = useState<Card | null>(null)
  return (
    <>
      {photo.sourceDeleted ? (
        <p className="panel note">{t.photo.gone}</p>
      ) : (
        <>
          <Picture card={photo} className="hero" eager />
          {photo.status !== 'live' && <p className="panel note">{t.mine.status[photo.status]}</p>}
          <div className="meta">
            <p>
              {photo.description}
              <br />
              <small>
                {t.photo.original} {t.photo.by(photo.mine ? t.photo.you : (photo.author ?? ''))}
                {photo.breed && `, ${photo.breed}`}
              </small>
            </p>
            <strong>{t.photo.likes(photo.likes)}</strong>
          </div>
          {photo.remixable && photo.status === 'live' ? (
            <a className="cta" href={href(`/photo/${photo.id}/meme`)}>
              {t.vote.makeMeme}
            </a>
          ) : (
            photo.status === 'live' && <p className="panel note">{t.photo.remixesOff}</p>
          )}
        </>
      )}
      <h2>{t.vote.remixes(memes.length)}</h2>
      {memes.length === 0 && photo.remixable && <p>{t.photo.noRemixes}</p>}
      <ul className="grid">
        {memes.map((meme) => (
          <li key={meme.id}>
            <Meme meme={meme} onReport={() => setReported(meme)} />
          </li>
        ))}
      </ul>
      {!photo.sourceDeleted &&
        (photo.mine ? (
          <a className="link" href={href(`/photo/${photo.id}/delete`)}>
            {t.mine.delete}
          </a>
        ) : (
          <button type="button" className="link" onClick={() => setReported(photo)}>
            <Icon name="flag" size={18} /> {t.report.open}
          </button>
        ))}
      {reported && (
        <ReportDialog
          card={reported}
          onClose={() => setReported(null)}
          onDone={() => reported.type === 'photo' && go('/', { replace: true })}
        />
      )}
    </>
  )
}

function Meme({ meme, onReport }: { meme: Card; onReport: () => void }) {
  const { t } = useI18n()
  const save = useAction(async (_, card: Card) => {
    const text = card.meme && !card.meme.flat ? card.meme : null
    await saveMeme(await drawMeme(card.image, text, { watermark: true }), card.name)
  })
  const remove = useAction((backend, id: string) => backend.deleteMeme(id), { done: t.photo.memeDeleted })
  return (
    <>
      <Picture card={meme} />
      <p>
        {meme.mine ? t.photo.you : meme.author}
        <strong>{t.photo.likes(meme.likes)}</strong>
      </p>
      {meme.status !== 'live' && <p className="small">{t.mine.status[meme.status]}</p>}
      <div className="tools">
        <button
          type="button"
          className="icon"
          disabled={save.isPending}
          onClick={() => save.mutate(meme)}
          aria-label={t.photo.save}
          title={t.photo.save}
        >
          <Icon name="save" />
        </button>
        {meme.mine ? (
          <button type="button" className="link" disabled={remove.isPending} onClick={() => remove.mutate(meme.id)}>
            {t.photo.deleteMeme}
          </button>
        ) : (
          <button type="button" className="icon" onClick={onReport} aria-label={t.report.open} title={t.report.open}>
            <Icon name="flag" />
          </button>
        )}
      </div>
    </>
  )
}
