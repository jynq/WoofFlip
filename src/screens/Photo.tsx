import { useState } from 'react'
import type { Card, PhotoDetails } from '../backend/types'
import { Credit } from '../components/Credit'
import { Icon } from '../components/Icon'
import { Picture } from '../components/Picture'
import { ReportDialog } from '../components/ReportDialog'
import { Screen } from '../components/Shell'
import { Loaded } from '../components/States'
import { useAction, usePhoto } from '../hooks/queries'
import { useLinkId } from '../hooks/useLinkId'
import { useMemeFile } from '../hooks/useMemeFile'
import { go, href } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import { canSharePictures } from '../lib/share'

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
  const linkId = useLinkId(photo)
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
                {(photo.mine || photo.author) && (
                  <>
                    {t.photo.original} {t.photo.by(photo.mine ? t.photo.you : photo.author!)}
                    {photo.breed && `, ${photo.breed}`}
                    <br />
                  </>
                )}
                {photo.credit && <Credit credit={photo.credit} />}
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
            <Meme meme={meme} linkId={linkId} onReport={() => setReported(meme)} />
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

type MemeProps = { meme: Card; linkId: string | null; onReport: () => void }

function Meme({ meme, linkId, onReport }: MemeProps) {
  const { t } = useI18n()
  const { save, share, copyLink } = useMemeFile({
    image: meme.image,
    name: meme.name,
    meme: meme.meme && !meme.meme.flat ? meme.meme : null,
    photoId: linkId,
    credit: meme.credit,
  })
  const sheet = canSharePictures()
  const remove = useAction((backend, id: string) => backend.deleteMeme(id), { done: t.photo.memeDeleted })
  return (
    <>
      <Picture card={meme} />
      <p>
        {meme.mine ? t.photo.you : (meme.author ?? 'WoofFlip')}
        <strong>{t.photo.likes(meme.likes)}</strong>
      </p>
      {meme.status !== 'live' && <p className="small">{t.mine.status[meme.status]}</p>}
      <div className="tools">
        <button
          type="button"
          className="icon"
          disabled={share.isPending}
          onClick={() => (sheet ? share.mutate() : void copyLink())}
          aria-label={sheet ? t.share.share : t.share.copy}
          title={sheet ? t.share.share : t.share.copy}
        >
          <Icon name={sheet ? 'share' : 'link'} />
        </button>
        <button
          type="button"
          className="icon"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          aria-label={t.share.save}
          title={t.share.save}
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
