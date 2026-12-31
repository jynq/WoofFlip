import type { Lang } from '../../i18n'
import { hasContent } from '../../lib/layout'
import { AppError, type Backend, type Card, type Target } from '../types'
import { SAMPLES } from './samples'
import { createStore, type DemoMeme, type DemoPhoto, type DemoState } from './store'

const DECK_SIZE = 20
const NICK = /^[\p{L}\p{N}._-]{3,20}$/u

const key = ({ type, id }: Target) => `${type}:${id}`
const today = () => new Date().toLocaleDateString('sv')

/** Same order all day, a new one tomorrow. */
function shuffleKey(text: string) {
  let hash = 2166136261
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619)
  // Without this mixing, days that differ by one digit get almost the same order.
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
  return (hash ^ (hash >>> 16)) >>> 0
}

export function createDemoBackend(getLang: () => Lang): Backend {
  const store = createStore()
  const urls = new WeakMap<Blob, string>()
  const urlOf = (blob: Blob | null) => {
    if (!blob) return ''
    if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob))
    return urls.get(blob)!
  }

  const likes = (state: DemoState, target: Target, base = 0) => base + (state.votes[key(target)]?.liked ? 1 : 0)
  const isHidden = (state: DemoState, card: Card) =>
    state.reported.includes(key(card)) ||
    state.reported.includes(`photo:${card.photoId}`) ||
    (!card.mine && card.author !== null && state.blocked.includes(card.author))

  function ownPhoto(state: DemoState, p: DemoPhoto): Card {
    return {
      type: 'photo',
      id: p.id,
      photoId: p.id,
      name: p.name,
      description: p.picture ? p.description : '',
      kind: p.kind,
      breed: p.breed || null,
      image: urlOf(p.picture),
      author: p.picture ? state.nick : null,
      mine: true,
      likes: 0,
      remixes: state.memes.filter((m) => m.photoId === p.id).length,
      remixable: p.remixable,
      petWet: p.petWet,
      sourceDeleted: !p.picture,
      status: 'live',
    }
  }

  const ownMeme = (state: DemoState, m: DemoMeme, photo: Card): Card => ({
    ...photo,
    type: 'meme',
    id: m.id,
    author: state.nick,
    mine: true,
    likes: 0,
    image: m.picture ? urlOf(m.picture) : photo.image,
    meme: { top: m.top, bottom: m.bottom, style: m.style, layout: m.layout, flat: Boolean(m.picture) },
  })

  function allCards(state: DemoState): Card[] {
    const lang = getLang()
    const photos: Card[] = SAMPLES.map((s) => ({
      type: 'photo',
      id: s.id,
      photoId: s.id,
      name: s.name,
      description: s.description[lang],
      kind: s.kind,
      breed: null,
      image: `${import.meta.env.BASE_URL}samples/${s.id}.webp`,
      focus: s.focus,
      author: s.author,
      mine: false,
      likes: likes(state, { type: 'photo', id: s.id }, s.likes),
      remixes: s.memes.length + state.memes.filter((m) => m.photoId === s.id).length,
      remixable: true,
      petWet: false,
      sourceDeleted: false,
      status: 'live',
    }))
    const sampleMemes = SAMPLES.flatMap((s, i) =>
      s.memes.map((m): Card => ({
        ...photos[i],
        type: 'meme',
        id: m.id,
        author: m.author,
        likes: likes(state, { type: 'meme', id: m.id }, m.likes),
        meme: { top: m.top[lang], bottom: m.bottom[lang], style: m.style, flat: false },
      })),
    )
    photos.push(...state.photos.map((p) => ownPhoto(state, p)))
    const byId = new Map(photos.map((p) => [p.id, p]))
    const ownMemes = state.memes.flatMap((m) => {
      const photo = byId.get(m.photoId)
      return photo ? [ownMeme(state, m, photo)] : []
    })
    return [...photos, ...sampleMemes, ...ownMemes]
  }

  const requireNick = (state: DemoState) => {
    if (!state.nick) throw new AppError('no_account')
  }
  const findOwn = (state: DemoState, id: string) => {
    const photo = state.photos.find((p) => p.id === id)
    if (!photo) throw new AppError('not_found')
    return photo
  }

  async function chooseNick(nick: string, adult: boolean) {
    if (!adult) throw new AppError('adult_required')
    if (!NICK.test(nick)) throw new AppError('nick_invalid')
    if (SAMPLES.some((s) => [s, ...s.memes].some((x) => x.author.toLowerCase() === nick.toLowerCase()))) {
      throw new AppError('nick_taken')
    }
    await store.update((s) => {
      s.nick = nick
    })
  }

  const notInDemo = async (): Promise<never> => {
    throw new AppError('not_allowed')
  }

  return {
    demo: true,

    async viewer() {
      const { nick, notices } = await store.read()
      return { signedIn: nick !== null, nick, admin: false, unread: notices.filter((n) => n.unread).length }
    },

    async deck(kind) {
      const state = await store.read()
      const day = today()
      const done = Object.values(state.votes).filter((v) => v.day === day).length
      const cards = allCards(state)
        .filter((c) => !c.mine && (!kind || c.kind === kind) && !isHidden(state, c) && state.votes[key(c)]?.day !== day)
        .sort((a, b) => shuffleKey(day + key(a)) - shuffleKey(day + key(b)))
        .slice(0, Math.max(0, DECK_SIZE - done))
      return { cards, done, size: DECK_SIZE }
    },
    vote: (target, liked) =>
      store.update((s) => {
        s.votes[key(target)] = { liked, day: today() }
      }),
    undoVote: (target) =>
      store.update((s) => {
        delete s.votes[key(target)]
      }),
    async ranking() {
      const state = await store.read()
      return allCards(state)
        .filter((c) => !c.mine && !isHidden(state, c))
        .sort((a, b) => b.likes - a.likes || shuffleKey(key(a)) - shuffleKey(key(b)))
        .slice(0, 10)
    },
    async photo(id) {
      const state = await store.read()
      const cards = allCards(state).filter((c) => c.photoId === id && !isHidden(state, c))
      const photo = cards.find((c) => c.type === 'photo')
      if (!photo) throw new AppError('not_found')
      return { photo, memes: cards.filter((c) => c.type === 'meme').sort((a, b) => b.likes - a.likes) }
    },
    async mine() {
      const state = await store.read()
      const own = allCards(state).filter((c) => c.mine)
      const photos = own.filter((c) => c.type === 'photo').reverse()
      return {
        photos: photos.filter((p) => !p.sourceDeleted),
        kept: photos.filter((p) => p.sourceDeleted),
        memes: own.filter((c) => c.type === 'meme').reverse(),
        notices: state.notices,
        blocked: state.blocked,
      }
    },
    markNoticesRead: () =>
      store.update((s) => {
        s.notices = s.notices.map((n) => ({ ...n, unread: false }))
      }),

    async addPhoto({ owns, licence, ...photo }) {
      requireNick(await store.read())
      if (!owns || !licence) throw new AppError('consent_required')
      const breed = photo.kind === 'dog' ? photo.breed.trim() : ''
      await store.update((s) => {
        s.photos.push({
          ...photo,
          breed,
          petWet: photo.petWet && breed !== '' && !photo.hasPeople,
          id: crypto.randomUUID(),
          remixable: true,
          addedAt: Date.now(),
        })
      })
      return 'live'
    },
    async addMeme(photoId, meme) {
      const state = await store.read()
      requireNick(state)
      if (!hasContent(meme)) throw new AppError('text_required')
      const photo = allCards(state).find((c) => c.type === 'photo' && c.id === photoId)
      if (!photo || photo.sourceDeleted) throw new AppError('not_found')
      if (!photo.remixable) throw new AppError('remixes_off')
      await store.update((s) => {
        s.memes.push({ ...meme, id: crypto.randomUUID(), photoId })
      })
    },
    setRemixable: (id, on) =>
      store.update((s) => {
        findOwn(s, id).remixable = on
      }),
    withdrawPetWet: (id) =>
      store.update((s) => {
        findOwn(s, id).petWet = false
      }),
    deletePhoto: (id, keep) =>
      store.update((s) => {
        const photo = findOwn(s, id)
        const pictures = new Map(keep?.map((m) => [m.id, m.picture]))
        s.memes = s.memes.flatMap((m) => {
          if (m.photoId !== id) return [m]
          const picture = pictures.get(m.id)
          return picture ? [{ ...m, picture }] : []
        })
        if (pictures.size) Object.assign(photo, { picture: null, petWet: false, remixable: false })
        else s.photos = s.photos.filter((p) => p !== photo)
      }),
    deleteKeptMemes: (id) =>
      store.update((s) => {
        s.memes = s.memes.filter((m) => m.photoId !== id)
        s.photos = s.photos.filter((p) => p.id !== id)
      }),
    deleteMeme: (id) =>
      store.update((s) => {
        const meme = s.memes.find((m) => m.id === id)
        s.memes = s.memes.filter((m) => m !== meme)
        // A deleted original only exists for the sake of its memes.
        s.photos = s.photos.filter((p) => p.picture || s.memes.some((m) => m.photoId === p.id))
      }),

    report: (target) =>
      store.update((s) => {
        s.reported.push(key(target))
      }),
    async blockAuthor(target) {
      const author = allCards(await store.read()).find((c) => key(c) === key(target))?.author
      if (!author) return
      await store.update((s) => {
        if (!s.blocked.includes(author)) s.blocked.push(author)
      })
    },
    unblock: (nick) =>
      store.update((s) => {
        s.blocked = s.blocked.filter((n) => n !== nick)
      }),
    queue: notInDemo,
    moderate: notInDemo,

    // Notifications come from a server, and the demo has none.
    pushKey: async () => null,
    savePush: notInDemo,
    removePush: async () => {},

    async signUp({ nick, adult }) {
      await chooseNick(nick, adult)
      return 'done'
    },
    chooseNick,
    signIn: notInDemo,
    signOut: notInDemo,
    sendPasswordReset: notInDemo,
    setPassword: notInDemo,
    onPasswordRecovery: () => () => {},
    deleteAccount: () => store.clear(),
  }
}
