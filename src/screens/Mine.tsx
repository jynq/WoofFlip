import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { hasServer, useBackend } from '../backend'
import type { Card, Mine as MineData, Notice } from '../backend/types'
import { MemeChoice } from '../components/MemeChoice'
import { Dialog } from '../components/Dialog'
import { PushSetting } from '../components/PushSetting'
import { Picture } from '../components/Picture'
import { Screen, ThemeToggle } from '../components/Shell'
import { Loaded } from '../components/States'
import { useAction, useMine, useViewer } from '../hooks/queries'
import { go, href, joinHref, signInHref } from '../hooks/useRoute'
import { LANGS, LOCALES, useI18n } from '../i18n'
import { finishMemes } from '../lib/keep'
import { currentPush } from '../lib/push'

export function Mine() {
  const { t } = useI18n()
  const viewer = useViewer()
  const member = Boolean(viewer.data?.nick)
  const query = useMine(member)
  return (
    <Screen title={viewer.data?.nick ?? t.mine.title} tab="me">
      <Loaded query={viewer}>
        {() =>
          member ? (
            <Loaded query={query}>{(mine) => <Content mine={mine} />}</Loaded>
          ) : (
            <>
              <p>{t.mine.guest}</p>
              <a className="cta" href={joinHref('/me')}>
                {t.account.join}
              </a>
              <a className="ghost" href={href('/meme')}>
                {t.quick.noAccount}
              </a>
              {hasServer() && (
                <a className="link" href={signInHref()}>
                  {t.account.haveAccount}
                </a>
              )}
            </>
          )
        }
      </Loaded>
      <Settings mine={query.data} />
    </Screen>
  )
}

function Content({ mine }: { mine: MineData }) {
  const { t } = useI18n()
  const purge = useAction((backend, id: string) => backend.deleteKeptMemes(id), { done: t.mine.purged })
  const unblock = useAction((backend, nick: string) => backend.unblock(nick))
  return (
    <>
      {mine.notices.length > 0 && <News notices={mine.notices} />}
      <h2>{t.mine.photos}</h2>
      {mine.photos.length === 0 && (
        <>
          <p>{t.mine.noPhotos}</p>
          <a className="cta" href={href('/add')}>
            {t.vote.toAdd}
          </a>
        </>
      )}
      <ul className="grid">
        {mine.photos.map((photo) => (
          <li key={photo.id}>
            <OwnPhoto photo={photo} />
          </li>
        ))}
      </ul>
      {mine.kept.length > 0 && (
        <>
          <h2>{t.mine.kept}</h2>
          <ul className="stack">
            {mine.kept.map((photo) => (
              <li key={photo.id} className="panel note">
                <a href={href(`/photo/${photo.id}`)}>{photo.name}</a>
                <p>{t.mine.keptCount(photo.remixes)}</p>
                <button
                  type="button"
                  className="link"
                  disabled={purge.isPending}
                  onClick={() => purge.mutate(photo.id)}
                >
                  {t.mine.purge}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {mine.memes.length > 0 && (
        <>
          <h2>{t.mine.memes}</h2>
          <ul className="grid">
            {mine.memes.map((meme) => (
              <li key={meme.id}>
                <a href={href(`/photo/${meme.photoId}`)}>
                  <Picture card={meme} />
                </a>
                <p>
                  {meme.status === 'live' ? meme.name : t.mine.status[meme.status]}
                  <strong>{t.photo.likes(meme.likes)}</strong>
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
      {mine.blocked.length > 0 && (
        <>
          <h2>{t.mine.blocked}</h2>
          <ul>
            {mine.blocked.map((nick) => (
              <li key={nick} className="setting">
                {nick}
                <button type="button" className="link" onClick={() => unblock.mutate(nick)}>
                  {t.mine.unblock}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

function OwnPhoto({ photo }: { photo: Card }) {
  const { t } = useI18n()
  const remixable = useAction((backend, on: boolean) => backend.setRemixable(photo.id, on), {
    done: photo.remixable ? t.mine.remixesOffDone : t.mine.remixesOnDone,
  })
  const petWet = useAction((backend, id: string) => backend.withdrawPetWet(id), { done: t.mine.petWetWithdrawn })
  return (
    <>
      <a href={href(`/photo/${photo.id}`)}>
        <Picture card={photo} />
      </a>
      <p>
        {photo.name}
        <strong>{t.photo.likes(photo.likes)}</strong>
      </p>
      {photo.status !== 'live' && <p className="small">{t.mine.status[photo.status]}</p>}
      <button
        type="button"
        className="link"
        disabled={remixable.isPending}
        onClick={() => remixable.mutate(!photo.remixable)}
      >
        {photo.remixable ? t.mine.remixesOff : t.mine.remixesOn}
      </button>
      {photo.petWet && (
        <button type="button" className="link" disabled={petWet.isPending} onClick={() => petWet.mutate(photo.id)}>
          {t.mine.withdrawPetWet}
        </button>
      )}
      <a className="link" href={href(`/photo/${photo.id}/delete`)}>
        {t.mine.delete}
      </a>
    </>
  )
}

function News({ notices }: { notices: Notice[] }) {
  const { t, lang } = useI18n()
  const backend = useBackend()
  const queries = useQueryClient()
  // Remembered from the first render, so "new" marks stay visible while the list is being read.
  const [fresh] = useState(() => new Set(notices.filter((n) => n.unread).map((n) => n.id)))
  const anyUnread = notices.some((n) => n.unread)
  useEffect(() => {
    if (!anyUnread) return
    void backend.markNoticesRead().then(
      () => queries.invalidateQueries({ queryKey: ['viewer'] }),
      () => {},
    )
  }, [anyUnread, backend, queries])

  const time = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <>
      <h2>{t.mine.news}</h2>
      <ul className="stack">
        {notices.map((n) => {
          const text = t.mine.notices[n.kind](n.name ?? '', n.nick ?? '')
          return (
            <li key={n.id} className={fresh.has(n.id) ? 'panel note fresh' : 'panel note'}>
              {n.photoId ? <a href={href(`/photo/${n.photoId}`)}>{text}</a> : text}
              {n.reason && <p>{t.mine.reason(n.reason)}</p>}
              <small className="dim">{time.format(new Date(n.at))}</small>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** Drops what the app remembers about the person who has just left. */
function useForgetViewer() {
  const queries = useQueryClient()
  return () => {
    queries.setQueryData(['viewer'], { signedIn: false, access: false, nick: null, admin: false, unread: 0 })
    queries.removeQueries({ queryKey: ['content', 'mine'] })
  }
}

function Settings({ mine }: { mine?: MineData }) {
  const { t, lang, setLang } = useI18n()
  const { demo } = useBackend()
  const viewer = useViewer().data
  const [removing, setRemoving] = useState(false)
  const forget = useForgetViewer()
  const signOut = useAction(async (backend) => {
    // Whoever uses this device next must not get notifications meant for this person.
    const push = await currentPush()
    if (push) {
      await push.unsubscribe()
      await backend.removePush(push.endpoint).catch(() => {})
    }
    await backend.signOut()
    forget()
  })
  return (
    <>
      <h2>{t.mine.settings}</h2>
      <div className="panel">
        <div className="setting">
          <label htmlFor="lang">{t.mine.lang}</label>
          <select id="lang" value={lang} onChange={(e) => setLang(LANGS.find((l) => l === e.target.value) ?? lang)}>
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {LOCALES[l].langName}
              </option>
            ))}
          </select>
        </div>
        <div className="setting">
          <span>{t.mine.theme}</span>
          <ThemeToggle />
        </div>
        {viewer?.nick && <PushSetting />}
        {viewer?.admin && (
          <a className="link" href={href('/moderation')}>
            {t.mine.moderation}
          </a>
        )}
        <a className="link" href={href('/terms')}>
          {t.mine.terms}
        </a>
        <a className="link" href={href('/privacy')}>
          {t.mine.privacy}
        </a>
        {demo && (
          <a className="link" href={href('/credits')}>
            {t.mine.credits}
          </a>
        )}
        {viewer?.signedIn && !demo && (
          <button type="button" className="link" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
            {t.account.signOut}
          </button>
        )}
        {viewer?.signedIn && (
          <button type="button" className="link" onClick={() => setRemoving(true)}>
            {demo ? t.account.removeDemo : t.account.remove}
          </button>
        )}
      </div>
      <footer>
        {t.ui.version} {__APP_VERSION__}
        <br />
        {t.ui.rights}
      </footer>
      {removing && <RemoveAccount photos={mine?.photos ?? []} onClose={() => setRemoving(false)} />}
    </>
  )
}

function RemoveAccount({ photos, onClose }: { photos: Card[]; onClose: () => void }) {
  const { t } = useI18n()
  const { demo } = useBackend()
  const [keep, setKeep] = useState(false)
  const forget = useForgetViewer()
  const asksAboutMemes = !demo && photos.some((p) => p.remixes > 0)
  const remove = useAction(
    async (backend, keepMemes: boolean) => {
      if (!demo) {
        // One by one, so the authors of memes that disappear are told about it.
        for (const { id } of photos) {
          const memes = keepMemes ? await finishMemes((await backend.photo(id)).memes) : null
          await backend.deletePhoto(id, memes)
        }
      }
      await backend.deleteData()
      await (await currentPush())?.unsubscribe()
      if (demo) return forget()
      // Signing out opens the demo, which keeps the address and so shows the confirmation.
      go('/deleted')
      await backend.signOut()
    },
    {
      done: demo ? t.account.removedDemo : undefined,
      after: () => {
        onClose()
        if (demo) go('/')
      },
    },
  )
  return (
    <Dialog title={demo ? t.account.removeDemoTitle : t.account.removeTitle} onClose={onClose}>
      <div className="stack">
        <p>{demo ? t.account.removeDemoText : t.account.removeText}</p>
        {asksAboutMemes && <MemeChoice keep={keep} onChange={setKeep} />}
        <button type="button" className="cta" disabled={remove.isPending} onClick={() => remove.mutate(keep)}>
          {demo ? t.account.removeDemo : t.account.remove}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          {t.ui.cancel}
        </button>
      </div>
    </Dialog>
  )
}
