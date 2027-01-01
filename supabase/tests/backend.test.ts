// Runs the web app's own Supabase client against a local stack: `npm run db -- start`, then `npm run test:db`.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { round, type Outcome, type Payload } from '../../sender/round.ts'
import { connect } from '../../sender/server.ts'
import { senderToken } from '../../sender/token.ts'
import { createSupabaseBackend } from '../../src/backend/supabase.ts'
import type { Backend, NewPhoto } from '../../src/backend/types.ts'

const status = execFileSync('npm', ['run', '--silent', 'db', '--', 'status', '--output', 'env'], { encoding: 'utf8' })
const env = Object.fromEntries([...status.matchAll(/^(\w+)="(.*)"$/gm)].map(([, name, value]) => [name, value]))
const { API_URL, PUBLISHABLE_KEY, SECRET_KEY, DB_URL, JWT_SECRET } = env
const PASSWORD = 'correct horse battery'

const sql = (query: string) => execFileSync('psql', [DB_URL, '-qtAX', '-c', query], { encoding: 'utf8' }).trim()
const newClient = (key = PUBLISHABLE_KEY) =>
  createClient(API_URL, key, {
    db: { schema: 'woofflip' },
    auth: { persistSession: false, autoRefreshToken: false },
  }) as unknown as SupabaseClient
const service = newClient(SECRET_KEY)
const invite = (id: string) => sql(`insert into private.app_members (app, user_id) values ('woofflip', '${id}')`)
const picture = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })
const uniqueNick = (name: string) => `${name}-${randomUUID().slice(0, 8)}`

type Person = { app: Backend; client: SupabaseClient; id: string; nick: string }

function visitor() {
  const client = newClient()
  return { client, app: createSupabaseBackend(API_URL, PUBLISHABLE_KEY, client) }
}

/** Someone with a sign-in on the server, who may have been invited only to another app. */
async function stranger() {
  const { client, app } = visitor()
  const email = `${randomUUID()}@example.com`
  const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true })
  if (error) throw error
  await app.signIn(email, PASSWORD)
  return { app, client, email, id: data.user.id }
}

async function member(name: string): Promise<Person> {
  const { app, client, id } = await stranger()
  invite(id)
  const nick = uniqueNick(name)
  await app.chooseNick(nick, true)
  return { app, client, nick, id }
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
let reader: Person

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
  sql('delete from woofflip_private.photos')
  ;[owner, author, admin, reader] = await Promise.all(['owner', 'author', 'admin', 'reader'].map(member))
  sql(`insert into woofflip_private.admins values ('${admin.id}')`)
})
// Keeps the daily limits out of the way of tests that are not about them.
beforeEach(() => {
  sql(`update woofflip_private.photos set created_at = created_at - interval '2 days'`)
})
afterAll(async () => {
  await Promise.all([owner, author, admin, reader].map(({ id }) => service.auth.admin.deleteUser(id)))
})

describe('accounts', () => {
  it('opens an invitation once, then asks for a password, a nickname and the age', async () => {
    const email = `${randomUUID()}@example.com`
    const { data } = await service.auth.admin.generateLink({ type: 'invite', email })
    const id = data.user!.id
    invite(id)
    const link = { type: 'invite' as const, code: data.properties!.hashed_token }
    const { app } = visitor()
    await app.openLink(link)
    await expect(app.setPassword('too short')).rejects.toMatchObject({ code: 'weak_password' })
    await app.setPassword(PASSWORD)
    expect(await app.viewer()).toMatchObject({ signedIn: true, access: true, nick: null })
    const meme = { top: 'x', bottom: '', style: 'classic' as const }
    await expect(app.addMeme(await livePhoto(), meme)).rejects.toMatchObject({ code: 'no_account' })

    const nick = uniqueNick('new')
    await expect(app.chooseNick(nick, false)).rejects.toMatchObject({ code: 'adult_required' })
    await expect(app.chooseNick(owner.nick.toUpperCase(), true)).rejects.toMatchObject({ code: 'nick_taken' })
    await app.chooseNick(nick, true)
    expect(await app.viewer()).toMatchObject({ nick, admin: false })
    await visitor().app.signIn(email, PASSWORD)
    await expect(visitor().app.openLink(link)).rejects.toMatchObject({ code: 'link_invalid' })
    await service.auth.admin.deleteUser(id)
  })

  it('is closed to people who sign up on their own', async () => {
    const { client } = visitor()
    const form = { email: `${randomUUID()}@example.com`, password: PASSWORD }
    expect((await client.auth.signUp(form)).error?.code).toBe('signup_disabled')
    expect((await client.auth.signInAnonymously()).error).not.toBeNull()
  })

  it('gives nothing to a visitor or to an account of another app', async () => {
    const id = await livePhoto()
    const path = sql(`select path from woofflip_private.photos where id = '${id}'`)
    const other = await stranger()
    expect(await other.app.viewer()).toMatchObject({ signedIn: true, access: false, nick: null })
    await expect(other.app.chooseNick(uniqueNick('other'), true)).rejects.toMatchObject({ code: 'no_access' })

    const functions = sql(`select p.proname || ' ' || coalesce((select json_object_agg(name, null)::text
        from unnest(p.proargnames) name), '{}') from pg_proc p where pronamespace = 'woofflip'::regnamespace
        and has_function_privilege('authenticated', oid, 'execute')`)
      .split('\n')
      .map((line) => [line.slice(0, line.indexOf(' ')), JSON.parse(line.slice(line.indexOf(' ')))] as const)
      .filter(([name]) => name !== 'get_viewer')
    expect(functions.length).toBeGreaterThan(20)
    for (const [name, args] of functions) {
      expect((await other.client.rpc(name, args)).error?.message, name).toBe('no_access')
      expect((await visitor().client.rpc(name, args)).error, name).not.toBeNull()
    }
    for (const { client } of [other, visitor()]) {
      const bucket = client.storage.from('woofflip')
      expect((await bucket.createSignedUrl(path, 60)).error).not.toBeNull()
      expect((await bucket.list('originals')).data ?? []).toEqual([])
      const file = `originals/${randomUUID()}.jpg`
      expect((await bucket.upload(file, picture(), { contentType: 'image/jpeg' })).error).not.toBeNull()
    }
    await service.auth.admin.deleteUser(other.id)
  })
})

describe('photos', () => {
  it('stays private until a moderator approves it', async () => {
    const id = await addPhoto(owner)
    const mine = (await owner.app.mine()).photos[0]
    expect(mine).toMatchObject({ status: 'pending', petWet: true, breed: 'beagle' })
    expect(await canOpen(mine.image)).toBe(true)
    await expect(reader.app.photo(id)).rejects.toMatchObject({ code: 'not_found' })

    await admin.app.moderate({ type: 'photo', id }, true, '', false)
    const { photo } = await reader.app.photo(id)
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
    for (const table of ['photos', 'votes', 'profiles', 'reports', 'trash']) {
      for (const schema of ['woofflip', 'woofflip_private']) {
        expect((await author.client.schema(schema).from(table).select()).error).not.toBeNull()
      }
    }
    const path = sql(`select path from woofflip_private.photos where id = '${id}'`)
    await author.client.storage.from('woofflip').remove([path])
    expect(await canOpen((await owner.app.photo(id)).photo.image)).toBe(true)
    await expect(author.app.deletePhoto(id, null)).rejects.toMatchObject({ code: 'not_found' })
    await expect(author.client.rpc('get_trash')).resolves.toMatchObject({ error: { message: 'not_allowed' } })
    await expect(author.app.queue()).rejects.toMatchObject({ code: 'not_allowed' })
  })
})

describe('files', () => {
  const bucket = ({ client }: Person) => client.storage.from('woofflip')
  const upload = (person: Person, path: string) => bucket(person).upload(path, picture(), { contentType: 'image/jpeg' })
  const pathOf = (id: string) => sql(`select path from woofflip_private.photos where id = '${id}'`)

  async function expectFixed(person: Person, path: string) {
    await bucket(person).remove([path])
    expect((await upload(person, path)).error).not.toBeNull()
    expect((await bucket(person).download(path)).error).toBeNull()
  }

  it('of a photo cannot be replaced by its owner', async () => {
    const waiting = await addPhoto(owner)
    await expectFixed(owner, pathOf(waiting))
    await expectFixed(owner, pathOf(await livePhoto()))
  })

  it('of a kept meme cannot be replaced by whoever uploaded it', async () => {
    const id = await livePhoto()
    const meme = await addMeme(id)
    await owner.app.deletePhoto(id, [{ id: meme, picture: picture() }])
    await expectFixed(owner, sql(`select image_path from woofflip_private.memes where id = '${meme}'`))
  })

  it('cannot be replaced after it was discarded and used again', async () => {
    const id = await addPhoto(owner)
    const path = pathOf(id)
    await owner.client.rpc('delete_photo', { p_id: id })
    const { error } = await owner.client.rpc('add_photo', {
      p_path: path,
      p_name: 'Again',
      p_description: '',
      p_kind: 'dog',
      p_breed: null,
      p_has_people: false,
      p_owns: true,
      p_licence: true,
      p_pet_wet: false,
      p_terms: 'test',
    })
    expect(error).toBeNull()
    await expectFixed(owner, path)
    await expectFixed(admin, path)
    await admin.app.queue()
    expect(sql(`select count(*) from woofflip_private.trash where path = '${path}'`)).toBe('0')
  })

  it('cannot be put in the place of a missing one', async () => {
    const path = pathOf(await livePhoto())
    await service.storage.from('woofflip').remove([path])
    expect((await upload(owner, path)).error).not.toBeNull()
  })

  it('can be removed while nothing uses it', async () => {
    const path = `originals/${randomUUID()}.jpg`
    expect((await upload(owner, path)).error).toBeNull()
    await bucket(owner).remove([path])
    expect((await bucket(owner).download(path)).error).not.toBeNull()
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
    expect((await reader.app.ranking()).map((c) => c.id)).toContain(id)

    await author.app.undoVote(target)
    expect((await owner.app.photo(id)).photo.likes).toBe(0)
    expect((await author.app.deck(null)).cards.map((c) => c.id)).toContain(id)
  })

  it('stops at 20 votes a day', async () => {
    const id = await livePhoto()
    const voter = await member('voter')
    sql(`insert into woofflip_private.photos (owner, path, name, kind, terms_version, status)
      select '${owner.id}', 'originals/' || gen_random_uuid(), 'Fill', 'cat', 'test', 'live' from generate_series(1, 25)`)
    const deck = await voter.app.deck('cat')
    expect(deck.cards).toHaveLength(20)
    for (const card of deck.cards) await voter.app.vote(card, true)
    await expect(voter.app.vote({ type: 'photo', id }, true)).rejects.toMatchObject({ code: 'limit_reached' })
    expect(await voter.app.deck(null)).toMatchObject({ cards: [], done: 20 })
    sql(`delete from woofflip_private.photos where name = 'Fill'`)
    await voter.app.deleteData()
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
    expect((await reader.app.photo(id)).memes).toHaveLength(0)
    await admin.app.moderate({ type: 'meme', id: meme }, true, '', false)
    const { photo, memes } = await reader.app.photo(id)
    expect(photo).toMatchObject({ sourceDeleted: true, author: null, image: '', petWet: false, breed: null })
    expect(memes.map((m) => m.id)).toEqual([meme])
    expect(memes.map((m) => m.id)).not.toContain(late)
    expect(memes[0]).toMatchObject({ author: author.nick, meme: { flat: true } })
    expect(await canOpen(memes[0].image)).toBe(true)

    expect((await owner.app.mine()).kept.map((p) => p.id)).toContain(id)
    await owner.app.deleteKeptMemes(id)
    await expect(reader.app.photo(id)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('cannot be kept with a file someone else uploaded', async () => {
    const id = await livePhoto()
    const meme = await addMeme(id)
    const foreign = `kept/${randomUUID()}.jpg`
    await author.client.storage.from('woofflip').upload(foreign, picture(), { contentType: 'image/jpeg' })
    const { error } = await owner.client.rpc('delete_photo', { p_id: id, p_keep: [{ id: meme, path: foreign }] })
    expect(error?.message).toBe('not_allowed')
  })
})

describe('safety', () => {
  it('hides reported content until a moderator clears it', async () => {
    const id = await livePhoto()
    const target = { type: 'photo' as const, id }
    await author.app.report(target, 'stolen', 'Mine!')
    await expect(reader.app.photo(id)).rejects.toMatchObject({ code: 'not_found' })
    const item = (await admin.app.queue()).find((q) => q.id === id)
    expect(item?.reports).toEqual([{ reason: 'stolen', note: 'Mine!' }])

    await admin.app.moderate(target, true, '', false)
    const other = await member('other')
    await other.app.report(target, 'other', '')
    expect((await reader.app.photo(id)).photo.status).toBe('live')
    await other.app.deleteData()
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
    await thief.app.deleteData()
  })

  it('hides everything from a blocked person', async () => {
    const id = await livePhoto()
    const viewer = await member('viewer')
    await viewer.app.blockAuthor({ type: 'photo', id })
    expect((await viewer.app.mine()).blocked).toEqual([owner.nick])
    expect((await viewer.app.deck(null)).cards.filter((c) => c.author === owner.nick)).toEqual([])
    await viewer.app.unblock(owner.nick)
    expect((await viewer.app.deck(null)).cards.map((c) => c.id)).toContain(id)
    await viewer.app.deleteData()
  })
})

describe('meme layout', () => {
  const crown = { name: 'crown' as const, x: 50, y: 20, size: 1.2, turn: -15 }

  it('keeps the places of texts and stickers, and allows a meme with stickers only', async () => {
    const id = await livePhoto()
    const layout = { top: { x: 30, y: 70.5, size: 1.5 }, stickers: [crown] }
    await author.app.addMeme(id, { top: 'Hi', bottom: '', style: 'classic', layout })
    await author.app.addMeme(id, { top: '', bottom: '', style: 'classic', layout: { stickers: [crown] } })
    const { memes } = await reader.app.photo(id)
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

describe('starter content', () => {
  const credit = { author: "Sam O'Neil", url: 'https://www.flickr.com/photos/12345678@N00/123', licence: 'cc0' }
  const insert = (id: string, author = "'Sam O''Neil'", url = `'${credit.url}'`) =>
    sql(`insert into woofflip_private.photos
      (id, path, name, kind, focus, credit_author, credit_url, credit_licence, terms_version, status, created_at)
      values ('${id}', 'originals/${id}.jpg', 'Hrabia', 'cat', '64% 40%', ${author}, ${url}, 'cc0', 'starter', 'live',
        now() - interval '30 days');
      insert into woofflip_private.memes (id, photo_id, top_text, style) values ('${id}', '${id}', 'Hi', 'classic')`)

  it('names its real author, belongs to nobody and can be voted on and remixed', async () => {
    const id = randomUUID()
    insert(id)
    const { photo, memes } = await reader.app.photo(id)
    expect(photo).toMatchObject({ credit, author: null, mine: false, focus: '64% 40%' })
    expect(memes).toMatchObject([{ credit, author: null, mine: false }])
    await reader.app.vote({ type: 'photo', id }, true)
    await reader.app.vote({ type: 'meme', id }, true)
    await author.app.addMeme(id, { top: 'Mine', bottom: '', style: 'classic' })
    const after = await reader.app.photo(id)
    expect(after.photo).toMatchObject({ likes: 1, remixes: 2 })
    expect(after.memes.find((m) => m.id === id)?.likes).toBe(1)

    await reader.app.blockAuthor({ type: 'meme', id })
    await reader.app.report({ type: 'photo', id }, 'stolen', '')
    await expect(reader.app.photo(id)).rejects.toMatchObject({ code: 'not_found' })
    await admin.app.moderate({ type: 'photo', id }, false, 'Not ours', true)
    expect(sql(`select count(*) from woofflip_private.memes where photo_id = '${id}'`)).toBe('0')
  })

  it('needs the whole credit, and a link to Flickr', () => {
    expect(() => insert(randomUUID(), 'null')).toThrow()
    expect(() => insert(randomUUID(), "'X'", "'javascript:alert(1)'")).toThrow()
  })

  it('cannot be imitated with a nickname', async () => {
    const other = await stranger()
    invite(other.id)
    for (const nick of ['WoofFlip', 'woof_flip', 'woofflip-team']) {
      await expect(other.app.chooseNick(nick, true)).rejects.toMatchObject({ code: 'nick_taken' })
    }
    await service.auth.admin.deleteUser(other.id)
  })
})

describe('phone notifications', () => {
  const device = (endpoint = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`) => ({
    endpoint,
    keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
  })
  let sender: ReturnType<typeof connect>
  /** Runs the sender once and returns what reached the phones. */
  async function sent(outcome: Outcome = 'sent') {
    const messages: (Payload & { endpoint: string })[] = []
    await round(sender, async ({ endpoint }, payload) => {
      messages.push({ endpoint, ...payload })
      return outcome
    })
    return messages
  }
  const nextDay = () =>
    sql(`update woofflip_private.profiles set last_push_at = last_push_at - interval '25 hours';
      update woofflip_private.notices set created_at = created_at - interval '25 hours';
      update woofflip_private.memes set created_at = created_at - interval '25 hours';
      update woofflip_private.push_devices set created_at = created_at - interval '25 hours'`)

  beforeAll(() => {
    sql('delete from woofflip_private.push_key')
    sender = connect(API_URL, PUBLISHABLE_KEY, senderToken(JWT_SECRET))
  })
  beforeEach(() => {
    sql('delete from woofflip_private.push_devices; update woofflip_private.profiles set last_push_at = null')
  })
  afterAll(() => {
    sql('delete from woofflip_private.push_key')
  })

  it('are offered once the sender has run', async () => {
    expect(await owner.app.pushKey()).toBeNull()
    await sender.setKey('C'.repeat(87))
    await sender.setKey('B'.repeat(87))
    expect(await owner.app.pushKey()).toBe('B'.repeat(87))
  })

  it('go out once a day, only to people who asked for them', async () => {
    const id = await livePhoto()
    await addMeme(id)
    expect(await sent()).toEqual([])

    const phone = device()
    await owner.app.savePush(phone, 'pl')
    expect(await sent()).toMatchObject([{ endpoint: phone.endpoint, title: 'Powiadomienia działają' }])
    expect(await sent()).toEqual([])

    await addMeme(id)
    const [message, ...rest] = await sent()
    expect(message).toEqual({
      endpoint: phone.endpoint,
      title: 'Ktoś przerobił Twojego psa!',
      body: `${author.nick} robi mema ze zdjęcia „Burek”`,
      photo: id,
    })
    expect(rest).toEqual([])

    await addMeme(id, 'Again')
    await addMeme(id, 'And again')
    expect(await sent()).toEqual([])
    nextDay()
    expect(await sent()).toMatchObject([{ body: 'Nowe memy z Twoich zdjęć: 2' }])
    nextDay()
    expect(await sent()).toEqual([])

    await owner.app.removePush(phone.endpoint)
    await addMeme(id, 'Off')
    expect(await sent()).toEqual([])
  })

  it('stay silent about own memes, blocked people and news already read', async () => {
    const id = await livePhoto()
    await owner.app.savePush(device(), 'en')
    await sent()
    await owner.app.addMeme(id, { top: 'Me', bottom: '', style: 'classic' })
    expect(await sent()).toEqual([])
    const meme = await addMeme(id)
    await owner.app.blockAuthor({ type: 'meme', id: meme })
    expect(await sent()).toEqual([])
    await owner.app.unblock(author.nick)
    await owner.app.markNoticesRead()
    expect(await sent()).toEqual([])
    await addMeme(id, 'New')
    expect(await sent()).toMatchObject([{ title: 'Someone remixed your dog!' }])
  })

  it('stop for people who lost access', async () => {
    const id = await livePhoto()
    await owner.app.savePush(device(), 'en')
    await sent()
    await addMeme(id)
    sql(`delete from private.app_members where user_id = '${owner.id}'`)
    expect(await sent()).toEqual([])
    invite(owner.id)
    expect(await sent()).toHaveLength(1)
  })

  it('are tried again when a push service is down, and forget a device that is gone', async () => {
    const id = await livePhoto()
    await owner.app.savePush(device(), 'en')
    await sent()
    await addMeme(id)
    expect(await sent('later')).toHaveLength(1)
    expect(await sent('gone')).toHaveLength(1)
    expect(sql('select count(*) from woofflip_private.push_devices')).toBe('0')
    expect(await sent()).toEqual([])
  })

  it('accept only known push services and move a device to its new owner', async () => {
    await expect(owner.app.savePush(device('https://example.com/fcm.googleapis.com/'), 'pl')).rejects.toThrow()
    await expect(owner.app.savePush(device('http://127.0.0.1/'), 'pl')).rejects.toThrow()
    const shared = device()
    await owner.app.savePush(shared, 'pl')
    await author.app.savePush(shared, 'pl')
    await owner.app.removePush(shared.endpoint)
    expect(sql(`select user_id from woofflip_private.push_devices where endpoint = '${shared.endpoint}'`)).toBe(
      author.id,
    )
  })

  it('give the sender nothing but its own functions', () => {
    const may = (what: string) => sql(`select string_agg(x::text, ',') from ${what}`)
    expect(
      may(`(select c.oid::regclass x from pg_class c where relnamespace in ('woofflip'::regnamespace,
        'woofflip_private'::regnamespace, 'private'::regnamespace, 'auth'::regnamespace, 'storage'::regnamespace)
        and relkind in ('r', 'v') and has_table_privilege('woofflip_sender', c.oid, 'select, insert, update, delete')) t`),
    ).toBe('')
    expect(
      may(`(select distinct proname x from pg_proc where pronamespace in ('woofflip'::regnamespace, 'woofflip_private'::regnamespace)
        and has_function_privilege('woofflip_sender', oid, 'execute') order by 1) t`),
    ).toBe('claim_greetings,claim_pushes,drop_push,return_push,set_push_key')
    expect(may(`(select 1 x from pg_roles where rolname = 'woofflip_sender' and rolcanlogin) t`)).toBe('')
  })

  it('leave the functions of the sender to the sender', async () => {
    for (const { client } of [owner, admin, visitor()]) {
      for (const name of ['claim_greetings', 'claim_pushes']) {
        expect((await client.rpc(name)).error?.code, name).toBe('42501')
      }
      expect((await client.rpc('set_push_key', { p_key: 'B'.repeat(87) })).error?.code).toBe('42501')
    }
    await expect(connect(API_URL, PUBLISHABLE_KEY, senderToken('x'.repeat(40))).news()).rejects.toThrow()
  })
})

describe('deleting the data', () => {
  it('removes the files but leaves the memes the owner kept', async () => {
    const leaver = await member('leaver')
    const kept = await addPhoto(leaver)
    const plain = await addPhoto(leaver)
    for (const id of [kept, plain]) await admin.app.moderate({ type: 'photo', id }, true, '', false)
    const meme = await addMeme(kept)
    await leaver.app.deletePhoto(kept, [{ id: meme, picture: picture() }])
    await admin.app.moderate({ type: 'meme', id: meme }, true, '', false)
    const { image } = (await reader.app.photo(plain)).photo

    await leaver.app.deleteData()
    expect(await canOpen(image)).toBe(false)
    await expect(reader.app.photo(plain)).rejects.toMatchObject({ code: 'not_found' })
    const left = (await reader.app.photo(kept)).memes
    expect(left.map((m) => m.id)).toEqual([meme])
    expect(await canOpen(left[0].image)).toBe(true)
  })

  it('keeps the sign-in, and a blocked person cannot start again', async () => {
    const guest = await member('guest')
    const added = await addPhoto(guest)
    await guest.app.deleteData()
    expect((await service.auth.admin.getUserById(guest.id)).data.user?.id).toBe(guest.id)
    expect(sql(`select count(*) from woofflip_private.photos where id = '${added}'`)).toBe('0')
    expect(await guest.app.viewer()).toMatchObject({ access: true, nick: null })

    await guest.app.chooseNick(guest.nick, true)
    sql(`update woofflip_private.profiles set banned_at = now() where id = '${guest.id}'`)
    await guest.app.deleteData()
    expect(await guest.app.viewer()).toMatchObject({ access: false, nick: null })
    await service.auth.admin.deleteUser(guest.id)
  })

  it('leaves no files behind, even of memes whose picture someone else uploaded', async () => {
    const id = await livePhoto()
    const [meme, second] = [await addMeme(id, 'One'), await addMeme(id, 'Two')]
    await owner.app.deletePhoto(
      id,
      [meme, second].map((m) => ({ id: m, picture: picture() })),
    )
    const files = `select count(*) from storage.objects o join woofflip_private.trash t on t.path = o.name`
    await author.app.deleteMeme(meme)
    expect(sql(files)).toBe('0')
    // As if the connection broke before the file was removed.
    await author.client.rpc('delete_meme', { p_id: second })
    expect(sql(files)).toBe('1')
    await admin.app.queue()
    expect(sql(files)).toBe('0')
    // The next visit also forgets who deleted them.
    await admin.app.queue()
    expect(sql('select count(*) from woofflip_private.trash')).toBe('0')
  })
})
