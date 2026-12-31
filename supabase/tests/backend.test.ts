// Runs the web app's own Supabase client against a local stack: `npm run db -- start`, then `npm run test:db`.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createSupabaseBackend } from '../../src/backend/supabase.ts'
import type { Backend, NewPhoto } from '../../src/backend/types.ts'

const status = execFileSync('npm', ['run', '--silent', 'db', '--', 'status', '--output', 'env'], { encoding: 'utf8' })
const env = Object.fromEntries([...status.matchAll(/^(\w+)="(.*)"$/gm)].map(([, name, value]) => [name, value]))
const { API_URL, PUBLISHABLE_KEY, SECRET_KEY, DB_URL } = env
const PASSWORD = 'correct horse battery'

const sql = (query: string) => execFileSync('psql', [DB_URL, '-qtAX', '-c', query], { encoding: 'utf8' }).trim()
const newClient = (key = PUBLISHABLE_KEY) =>
  createClient(API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
const service = newClient(SECRET_KEY)
const picture = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })
const uniqueNick = (name: string) => `${name}-${randomUUID().slice(0, 8)}`

type Person = { app: Backend; client: SupabaseClient; id: string; nick: string }

function visitor() {
  const client = newClient()
  return { client, app: createSupabaseBackend(API_URL, PUBLISHABLE_KEY, client) }
}

async function member(name: string): Promise<Person> {
  const { client, app } = visitor()
  const email = `${randomUUID()}@example.com`
  const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true })
  if (error) throw error
  await app.signIn(email, PASSWORD)
  const nick = uniqueNick(name)
  await app.chooseNick(nick, true)
  return { app, client, nick, id: data.user.id }
}

const dog: Omit<NewPhoto, 'picture'> = {
  name: 'Burek',
  description: 'Waits for breakfast',
  kind: 'dog',
  breed: 'beagle',
  hasPeople: false,
  owns: true,
  licence: true,
  petWet: true,
}

async function addPhoto(person: Person, change: Partial<NewPhoto> = {}) {
  await person.app.addPhoto({ ...dog, picture: picture(), ...change })
  return (await person.app.mine()).photos[0].id
}

let owner: Person
let author: Person
let admin: Person

async function livePhoto(change: Partial<NewPhoto> = {}) {
  const id = await addPhoto(owner, change)
  await admin.app.moderate({ type: 'photo', id }, true, '', false)
  return id
}
async function addMeme(photoId: string, top = 'Monday') {
  await author.app.addMeme(photoId, { top, bottom: '', style: 'classic' })
  return (await author.app.mine()).memes[0].id
}
const canOpen = async (url: string) => (await fetch(url)).ok

beforeAll(async () => {
  sql('delete from public.photos')
  ;[owner, author, admin] = await Promise.all([member('owner'), member('author'), member('admin')])
  sql(`insert into private.admins values ('${admin.id}')`)
})
// Keeps the daily limits out of the way of tests that are not about them.
beforeEach(() => {
  sql(`update public.photos set created_at = created_at - interval '2 days'`)
})
afterAll(async () => {
  await Promise.all([owner, author, admin].map(({ id }) => service.auth.admin.deleteUser(id)))
})

describe('accounts', () => {
  it('turns a guest into a member and keeps the vote', async () => {
    const id = await livePhoto()
    const guest = visitor()
    await guest.app.vote({ type: 'photo', id }, true)
    const before = (await guest.client.auth.getUser()).data.user
    expect(before?.is_anonymous).toBe(true)
    expect(await guest.app.viewer()).toMatchObject({ signedIn: false, nick: null })

    const nick = uniqueNick('guest')
    const form = { nick, email: `${randomUUID()}@example.com`, password: PASSWORD, adult: true }
    expect(await guest.app.signUp(form)).toBe('done')
    expect(await guest.app.viewer()).toMatchObject({ signedIn: true, nick })
    expect((await guest.client.auth.getUser()).data.user?.id).toBe(before?.id)
    expect((await guest.app.deck(null)).done).toBe(1)
    await guest.app.deleteAccount()
  })

  it('requires the age confirmation and a free nickname', async () => {
    const { app } = visitor()
    const form = {
      nick: owner.nick.toUpperCase(),
      email: `${randomUUID()}@example.com`,
      password: PASSWORD,
      adult: true,
    }
    await expect(app.signUp(form)).rejects.toMatchObject({ code: 'nick_taken' })
    await expect(app.signUp({ ...form, nick: uniqueNick('kid'), adult: false })).rejects.toMatchObject({
      code: 'adult_required',
    })
  })

  it('does not let a guest add content', async () => {
    const id = await livePhoto()
    const guest = visitor()
    await guest.client.auth.signInAnonymously()
    const meme = { top: 'x', bottom: '', style: 'classic' as const }
    await expect(guest.app.addMeme(id, meme)).rejects.toMatchObject({ code: 'no_account' })
    await expect(guest.app.addPhoto({ ...dog, picture: picture() })).rejects.toThrow()
  })
})

describe('photos', () => {
  it('stays private until a moderator approves it', async () => {
    const id = await addPhoto(owner)
    const mine = (await owner.app.mine()).photos[0]
    expect(mine).toMatchObject({ status: 'pending', petWet: true, breed: 'beagle' })
    expect(await canOpen(mine.image)).toBe(true)
    await expect(visitor().app.photo(id)).rejects.toMatchObject({ code: 'not_found' })

    await admin.app.moderate({ type: 'photo', id }, true, '', false)
    const { photo } = await visitor().app.photo(id)
    expect(photo).toMatchObject({ status: 'live', author: owner.nick, mine: false, petWet: false })
    expect(await canOpen(photo.image)).toBe(true)
    expect((await owner.app.mine()).notices[0]).toMatchObject({ kind: 'photo_approved', name: 'Burek' })
  })

  it('needs both consents', async () => {
    await expect(owner.app.addPhoto({ ...dog, picture: picture(), licence: false })).rejects.toMatchObject({
      code: 'consent_required',
    })
  })

  it('never passes a photo with people to pet-wet', async () => {
    await addPhoto(owner, { hasPeople: true })
    expect((await owner.app.mine()).photos[0].petWet).toBe(false)
  })

  it('keeps tables and other people’s files out of reach', async () => {
    const id = await livePhoto()
    for (const table of ['photos', 'votes', 'profiles', 'reports', 'push_subscriptions']) {
      expect((await author.client.from(table).select()).error).not.toBeNull()
    }
    const path = sql(`select path from public.photos where id = '${id}'`)
    await author.client.storage.from('photos').remove([path])
    expect(await canOpen((await owner.app.photo(id)).photo.image)).toBe(true)
    await expect(author.app.deletePhoto(id, null)).rejects.toMatchObject({ code: 'not_found' })
    for (const call of ['record_review', 'account_files', 'review_subject', 'claim_push', 'drop_push']) {
      expect((await author.client.rpc(call, {})).error).not.toBeNull()
    }
    await expect(author.app.queue()).rejects.toMatchObject({ code: 'not_allowed' })
  })
})

describe('voting', () => {
  it('counts one vote each, hides "no" votes and allows an undo', async () => {
    const id = await livePhoto()
    const target = { type: 'photo' as const, id }
    await author.app.vote(target, true)
    await author.app.vote(target, false)
    await admin.app.vote(target, false)
    await owner.app.vote(target, true)
    const { photo } = await owner.app.photo(id)
    expect(photo.likes).toBe(1)
    expect(JSON.stringify(photo)).not.toContain('liked')
    expect((await author.app.deck(null)).cards.map((c) => c.id)).not.toContain(id)
    expect((await visitor().app.ranking()).map((c) => c.id)).toContain(id)

    await author.app.undoVote(target)
    expect((await owner.app.photo(id)).photo.likes).toBe(0)
    expect((await author.app.deck(null)).cards.map((c) => c.id)).toContain(id)
  })

  it('stops at 20 votes a day', async () => {
    const id = await livePhoto()
    const voter = await member('voter')
    sql(`insert into public.photos (owner, path, name, kind, terms_version, status)
      select '${owner.id}', 'originals/' || gen_random_uuid(), 'Fill', 'cat', 'test', 'live' from generate_series(1, 25)`)
    const deck = await voter.app.deck('cat')
    expect(deck.cards).toHaveLength(20)
    for (const card of deck.cards) await voter.app.vote(card, true)
    await expect(voter.app.vote({ type: 'photo', id }, true)).rejects.toMatchObject({ code: 'limit_reached' })
    expect(await voter.app.deck(null)).toMatchObject({ cards: [], done: 20 })
    sql(`delete from public.photos where name = 'Fill'`)
    await voter.app.deleteAccount()
  })
})

describe('memes', () => {
  it('tells the owner about a remix and respects the switch', async () => {
    const id = await livePhoto()
    await addMeme(id)
    expect((await owner.app.mine()).notices[0]).toMatchObject({ kind: 'remix', nick: author.nick, photoId: id })
    await owner.app.setRemixable(id, false)
    await expect(addMeme(id)).rejects.toMatchObject({ code: 'remixes_off' })
    expect((await owner.app.photo(id)).memes).toHaveLength(1)
  })

  it('go away with the original by default', async () => {
    const id = await livePhoto()
    await addMeme(id)
    const { image } = (await owner.app.photo(id)).photo
    await owner.app.deletePhoto(id, null)
    await expect(owner.app.photo(id)).rejects.toMatchObject({ code: 'not_found' })
    expect(await canOpen(image)).toBe(false)
    expect((await author.app.mine()).notices[0]).toMatchObject({ kind: 'meme_source_deleted', name: 'Burek' })
  })

  it('can stay as finished pictures, without the owner’s name', async () => {
    const id = await livePhoto()
    const meme = await addMeme(id, 'Keep me')
    const late = await addMeme(id, 'Too late')
    const { image } = (await owner.app.photo(id)).photo
    await owner.app.deletePhoto(id, [{ id: meme, picture: picture() }])
    expect(await canOpen(image)).toBe(false)

    // The new file waits for a moderator first.
    expect((await visitor().app.photo(id)).memes).toHaveLength(0)
    await admin.app.moderate({ type: 'meme', id: meme }, true, '', false)
    const { photo, memes } = await visitor().app.photo(id)
    expect(photo).toMatchObject({ sourceDeleted: true, author: null, image: '', petWet: false, breed: null })
    expect(memes.map((m) => m.id)).toEqual([meme])
    expect(memes.map((m) => m.id)).not.toContain(late)
    expect(memes[0]).toMatchObject({ author: author.nick, meme: { flat: true } })
    expect(await canOpen(memes[0].image)).toBe(true)

    expect((await owner.app.mine()).kept.map((p) => p.id)).toContain(id)
    await owner.app.deleteKeptMemes(id)
    await expect(visitor().app.photo(id)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('cannot be kept with a file someone else uploaded', async () => {
    const id = await livePhoto()
    const meme = await addMeme(id)
    const foreign = `kept/${randomUUID()}.jpg`
    await author.client.storage.from('photos').upload(foreign, picture(), { contentType: 'image/jpeg' })
    const { error } = await owner.client.rpc('delete_photo', { p_id: id, p_keep: [{ id: meme, path: foreign }] })
    expect(error?.message).toBe('not_allowed')
  })
})

describe('safety', () => {
  it('hides reported content until a moderator clears it', async () => {
    const id = await livePhoto()
    const target = { type: 'photo' as const, id }
    await author.app.report(target, 'stolen', 'Mine!')
    await expect(visitor().app.photo(id)).rejects.toMatchObject({ code: 'not_found' })
    const item = (await admin.app.queue()).find((q) => q.id === id)
    expect(item?.reports).toEqual([{ reason: 'stolen', note: 'Mine!' }])

    await admin.app.moderate(target, true, '', false)
    const other = await member('other')
    await other.app.report(target, 'other', '')
    expect((await visitor().app.photo(id)).photo.status).toBe('live')
    await other.app.deleteAccount()
  })

  it('removes a photo with its memes, gives the reason and can ban', async () => {
    const thief = await member('thief')
    const id = await addPhoto(thief)
    const target = { type: 'photo' as const, id }
    await admin.app.moderate(target, true, '', false)
    await addMeme(id)
    await expect(admin.app.moderate(target, false, ' ', false)).rejects.toMatchObject({ code: 'reason_required' })
    await admin.app.moderate(target, false, 'stolen photo', true)
    expect((await thief.app.mine()).notices[0]).toMatchObject({ kind: 'photo_removed', reason: 'stolen photo' })
    expect((await author.app.mine()).notices[0]).toMatchObject({ kind: 'meme_removed', reason: 'stolen photo' })
    await expect(addPhoto(thief)).rejects.toThrow()
    await thief.app.deleteAccount()
  })

  it('lets the automatic filter approve only clean photos without people', async () => {
    const review = async (target: string, id: string, flags: string[]) => {
      const { error } = await service.rpc('record_review', { p_target: target, p_id: id, p_flags: flags })
      expect(error).toBeNull()
    }
    const [flagged, people, clean] = [
      await addPhoto(owner),
      await addPhoto(owner, { hasPeople: true }),
      await addPhoto(owner),
    ]
    await review('photo', flagged, ['violence'])
    await review('photo', people, [])
    await review('photo', clean, [])
    const status = async (id: string) => (await owner.app.photo(id)).photo.status
    expect(await Promise.all([flagged, people, clean].map(status))).toEqual(['pending', 'pending', 'live'])
    const meme = await addMeme(clean)
    await review('meme', meme, ['hate'])
    expect((await visitor().app.photo(clean)).memes).toHaveLength(0)
    expect((await admin.app.queue()).find((q) => q.id === meme)?.flags).toEqual(['hate'])
  })

  it('hides everything from a blocked person', async () => {
    const id = await livePhoto()
    const viewer = await member('viewer')
    await viewer.app.blockAuthor({ type: 'photo', id })
    expect((await viewer.app.mine()).blocked).toEqual([owner.nick])
    expect((await viewer.app.deck(null)).cards.filter((c) => c.author === owner.nick)).toEqual([])
    await viewer.app.unblock(owner.nick)
    expect((await viewer.app.deck(null)).cards.map((c) => c.id)).toContain(id)
    await viewer.app.deleteAccount()
  })
})

describe('meme layout', () => {
  const crown = { name: 'crown' as const, x: 50, y: 20, size: 1.2, turn: -15 }

  it('keeps the places of texts and stickers, and allows a meme with stickers only', async () => {
    const id = await livePhoto()
    const layout = { top: { x: 30, y: 70.5, size: 1.5 }, stickers: [crown] }
    await author.app.addMeme(id, { top: 'Hi', bottom: '', style: 'classic', layout })
    await author.app.addMeme(id, { top: '', bottom: '', style: 'classic', layout: { stickers: [crown] } })
    const { memes } = await visitor().app.photo(id)
    expect(memes.map((m) => m.meme?.layout)).toEqual([layout, { stickers: [crown] }])
    const empty = { top: ' ', bottom: '', style: 'classic' as const }
    await expect(author.app.addMeme(id, empty)).rejects.toMatchObject({ code: 'text_required' })
  })

  it('refuses anything else in the layout', async () => {
    const id = await livePhoto()
    const wrong = [
      [],
      { note: 'x' },
      { top: { x: 1, y: 1 } },
      { top: { x: '1', y: 1, size: 1 } },
      { bottom: { x: 101, y: 1, size: 1 } },
      { stickers: {} },
      { stickers: [{ ...crown, name: '<script>' }] },
      { stickers: [{ ...crown, more: 1 }] },
      { stickers: Array(9).fill(crown) },
    ]
    for (const p_layout of wrong) {
      const args = { p_photo: id, p_top: 'Hi', p_bottom: '', p_style: 'classic', p_layout }
      expect((await author.client.rpc('add_meme', args)).error, JSON.stringify(p_layout)).not.toBeNull()
    }
  })
})

describe('phone notifications', () => {
  const device = (endpoint = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`) => ({
    endpoint,
    keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
  })
  const claim = async (meme: string, by = author) =>
    (await service.rpc('claim_push', { p_meme: meme, p_user: by.id }).throwOnError()).data

  it('goes out once a day, only to people who asked for it', async () => {
    const id = await livePhoto()
    expect(await claim(await addMeme(id))).toBeNull()

    const phone = device()
    await owner.app.savePush(phone, 'pl')
    const meme = await addMeme(id)
    expect(await claim(meme, admin)).toBeNull()
    expect(await claim(meme)).toMatchObject({
      photo: id,
      name: 'Burek',
      kind: 'dog',
      nick: author.nick,
      devices: [{ endpoint: phone.endpoint, lang: 'pl' }],
    })
    expect(await claim(await addMeme(id, 'Again'))).toBeNull()

    sql(`update public.profiles set last_push_at = now() - interval '25 hours' where id = '${owner.id}'`)
    await owner.app.removePush(phone.endpoint)
    expect(await claim(await addMeme(id, 'Off'))).toBeNull()
  })

  it('stays silent about blocked people and own memes', async () => {
    const id = await livePhoto()
    await owner.app.savePush(device(), 'en')
    sql(`update public.profiles set last_push_at = null where id = '${owner.id}'`)
    await owner.app.addMeme(id, { top: 'Me', bottom: '', style: 'classic' })
    expect(await claim((await owner.app.mine()).memes[0].id, owner)).toBeNull()
    const meme = await addMeme(id)
    await owner.app.blockAuthor({ type: 'meme', id: meme })
    expect(await claim(meme)).toBeNull()
    await owner.app.unblock(author.nick)
    expect(await claim(meme)).not.toBeNull()
  })

  it('accepts only known push services and moves a device to its new owner', async () => {
    await expect(owner.app.savePush(device('https://example.com/fcm.googleapis.com/'), 'pl')).rejects.toThrow()
    await expect(owner.app.savePush(device('http://127.0.0.1/'), 'pl')).rejects.toThrow()
    const shared = device()
    await owner.app.savePush(shared, 'pl')
    await author.app.savePush(shared, 'pl')
    await owner.app.removePush(shared.endpoint)
    const holder = `select user_id from public.push_subscriptions where endpoint = '${shared.endpoint}'`
    expect(sql(holder)).toBe(author.id)
  })
})

describe('deleting an account', () => {
  it('removes the files but leaves the memes the owner kept', async () => {
    const leaver = await member('leaver')
    const kept = await addPhoto(leaver)
    const plain = await addPhoto(leaver)
    for (const id of [kept, plain]) await admin.app.moderate({ type: 'photo', id }, true, '', false)
    const meme = await addMeme(kept)
    await leaver.app.deletePhoto(kept, [{ id: meme, picture: picture() }])
    await admin.app.moderate({ type: 'meme', id: meme }, true, '', false)
    const { image } = (await visitor().app.photo(plain)).photo

    await leaver.app.deleteAccount()
    expect(await canOpen(image)).toBe(false)
    await expect(visitor().app.photo(plain)).rejects.toMatchObject({ code: 'not_found' })
    const left = (await visitor().app.photo(kept)).memes
    expect(left.map((m) => m.id)).toEqual([meme])
    expect(await canOpen(left[0].image)).toBe(true)
  })
})
