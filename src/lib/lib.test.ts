import { describe, expect, it } from 'vitest'
import type { Card, Deck, MemeText } from '../backend/types'
import { parseHash } from '../hooks/useRoute'
import { returnCard, spreadDeck, takeCard } from './deck'
import {
  addSticker,
  changePart,
  changeStyle,
  hasContent,
  isPlaced,
  removeSticker,
  resetText,
  stickersOf,
} from './layout'
import { wrapText } from './memeText'
import { shareLink } from './share'
import { MAX_STICKERS } from './stickers'

const card = (type: Card['type'], id: string, photoId = id) => ({ type, id, photoId }) as Card

describe('deck', () => {
  it('keeps a meme away from its original', () => {
    const deck = [card('photo', 'a'), card('meme', 'a1', 'a'), card('photo', 'b'), card('photo', 'c')]
    expect(spreadDeck(deck).map((c) => c.id)).toEqual(['a', 'b', 'a1', 'c'])
    const same = [card('photo', 'a'), card('meme', 'a1', 'a')]
    expect(spreadDeck(same)).toEqual(same)
  })

  it('counts votes, stops at the daily limit and gives a card back', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id) => card('photo', id))
    const deck: Deck = { cards: [a, b, c], done: 18, size: 20 }
    const one = takeCard(deck, a)
    expect(one).toEqual({ cards: [b], done: 19, size: 20 })
    expect(takeCard(one, b)).toEqual({ cards: [], done: 20, size: 20 })
    expect(returnCard(one, a)).toEqual({ cards: [a, b], done: 18, size: 20 })
  })
})

describe('wrapText', () => {
  const measure = (text: string) => text.length
  it('breaks between words and splits a word only when it has to', () => {
    expect(wrapText('to be or not', 5, measure)).toEqual(['to be', 'or', 'not'])
    expect(wrapText('a longword b', 5, measure)).toEqual(['a', 'longw', 'ord b'])
    expect(wrapText('  ', 5, measure)).toEqual([])
  })
})

describe('parseHash', () => {
  it('reads the path and accepts only local return addresses', () => {
    expect(parseHash('#/photo/x/meme')).toEqual({ path: ['photo', 'x', 'meme'], next: null })
    expect(parseHash('#/join?next=%2Fadd').next).toBe('/add')
    expect(parseHash('#/join?next=https%3A%2F%2Fevil.example').next).toBeNull()
  })
})

describe('layout', () => {
  const empty: MemeText = { top: '', bottom: '', style: 'classic' }

  it('keeps everything on the photo and within the allowed sizes', () => {
    const { layout } = changePart({ ...empty, top: 'Hi' }, 'top', { x: -20, y: 140, size: 9 })
    expect(layout?.top).toEqual({ x: 0, y: 100, size: 2 })
    const withCrown = changePart(addSticker(empty, 'crown'), 0, { x: 20, y: 30.123, size: 0.01 })
    expect(stickersOf(withCrown)).toEqual([{ name: 'crown', x: 20, y: 30.12, size: 0.3, turn: 0 }])
  })

  it('counts a sticker as content, stops at the limit and removes the right one', () => {
    expect(hasContent({ ...empty, top: '  ' })).toBe(false)
    let meme = empty
    for (let i = 0; i < MAX_STICKERS + 2; i++) meme = addSticker(meme, i ? 'bow' : 'crown')
    expect(stickersOf(meme)).toHaveLength(MAX_STICKERS)
    expect(hasContent(meme)).toBe(true)
    expect(stickersOf(removeSticker(meme, 0)).some((s) => s.name === 'crown')).toBe(false)
  })

  it('puts texts back, but leaves stickers when the style changes', () => {
    const moved = changePart(addSticker(empty, 'bow'), 'top', { x: 10, y: 10, size: 1 })
    expect(changeStyle(moved, 'bubble').layout).toEqual({ stickers: stickersOf(moved) })
    expect(isPlaced(resetText(changePart(empty, 'top', { x: 1, y: 1, size: 1 }), 'top'))).toBe(false)
  })

  it('skips stickers that this version does not know', () => {
    const layout = { stickers: [{ name: 'monocle', x: 1, y: 1, size: 1, turn: 0 }] } as unknown as MemeText['layout']
    expect(stickersOf({ ...empty, layout })).toEqual([])
  })
})

describe('shareLink', () => {
  it('leads to the photo, or to the start page when nobody else can see it', () => {
    expect(shareLink('grump')).toBe('https://woofflip.jyn.com.pl/#/photo/grump')
    expect(shareLink(null)).toBe('https://woofflip.jyn.com.pl/')
  })
})
