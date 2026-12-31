import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Backend, NewPhoto } from '../types'
import { createDemoBackend } from './demo'

const photo: NewPhoto = {
  picture: new Blob(['x']),
  name: 'Burek',
  description: '',
  kind: 'dog',
  breed: 'beagle',
  hasPeople: false,
  owns: true,
  licence: true,
  petWet: true,
}
const meme = { top: 'Hi', bottom: '', style: 'classic' as const }

describe('demo backend', () => {
  let app: Backend
  beforeEach(() => {
    app = createDemoBackend(() => 'en')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('deals 20 cards a day and remembers votes', async () => {
    const { cards } = await app.deck(null)
    expect(cards).toHaveLength(20)
    for (const card of cards) await app.vote(card, true)
    expect(await app.deck(null)).toEqual({ cards: [], done: 20, size: 20 })
    await app.undoVote(cards[0])
    expect((await app.deck(null)).done).toBe(19)
  })

  it('deals a different deck the next day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const ids = async (day: number) => {
      vi.setSystemTime(new Date(2027, 0, day, 12))
      return (await app.deck(null)).cards.map((c) => c.id)
    }
    for (let day = 1; day < 9; day++) {
      const today = await ids(day)
      expect((await ids(day + 1)).filter((id) => today.includes(id)).length).toBeLessThan(12)
    }
  })

  it('survives a reload', async () => {
    await app.chooseNick('tester', true)
    expect((await createDemoBackend(() => 'en').viewer()).nick).toBe('tester')
  })

  it('asks for an account, consents and text', async () => {
    await expect(app.addPhoto(photo)).rejects.toMatchObject({ code: 'no_account' })
    await expect(app.chooseNick('x', true)).rejects.toMatchObject({ code: 'nick_invalid' })
    await expect(app.chooseNick('tester', false)).rejects.toMatchObject({ code: 'adult_required' })
    await app.chooseNick('tester', true)
    await expect(app.addPhoto({ ...photo, licence: false })).rejects.toMatchObject({ code: 'consent_required' })
    await expect(app.addMeme('grump', { ...meme, top: ' ' })).rejects.toMatchObject({ code: 'text_required' })
  })

  it('offers pet-wet only dogs of a named breed without people', async () => {
    await app.chooseNick('tester', true)
    await app.addPhoto(photo)
    await app.addPhoto({ ...photo, breed: ' ' })
    await app.addPhoto({ ...photo, hasPeople: true })
    await app.addPhoto({ ...photo, kind: 'cat' })
    expect((await app.mine()).photos.map((p) => p.petWet)).toEqual([false, false, false, true])
  })

  it('deletes a photo with its memes, or keeps the memes without it', async () => {
    await app.chooseNick('tester', true)
    await app.addPhoto(photo)
    await app.addPhoto(photo)
    const [first, second] = (await app.mine()).photos
    await app.addMeme(first.id, meme)
    await app.addMeme(second.id, meme)

    await app.deletePhoto(first.id, null)
    await expect(app.photo(first.id)).rejects.toMatchObject({ code: 'not_found' })

    const [kept] = (await app.photo(second.id)).memes
    await app.deletePhoto(second.id, [{ id: kept.id, picture: new Blob(['y']) }])
    const left = await app.photo(second.id)
    expect(left.photo).toMatchObject({ sourceDeleted: true, author: null, image: '' })
    expect(left.memes[0].meme?.flat).toBe(true)
    await expect(app.addMeme(second.id, meme)).rejects.toMatchObject({ code: 'not_found' })

    await app.deleteKeptMemes(second.id)
    expect(await app.mine()).toMatchObject({ photos: [], kept: [], memes: [] })
  })

  it('hides what was reported or blocked', async () => {
    await app.report({ type: 'photo', id: 'grump' }, 'other', '')
    await expect(app.photo('grump')).rejects.toMatchObject({ code: 'not_found' })
    await app.blockAuthor({ type: 'photo', id: 'trio' })
    expect((await app.ranking()).map((c) => c.author)).not.toContain('psia.mama')
    await app.unblock('psia.mama')
    expect((await app.ranking()).map((c) => c.author)).toContain('psia.mama')
  })
})
