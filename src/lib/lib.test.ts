import { describe, expect, it } from 'vitest'
import type { Card, Deck } from '../backend/types'
import { parseHash } from '../hooks/useRoute'
import { returnCard, spreadDeck, takeCard } from './deck'
import { wrapText } from './memeText'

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
