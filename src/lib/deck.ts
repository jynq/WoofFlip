import type { Card, Deck } from '../backend/types'

export const sameCard = (a: Pick<Card, 'type' | 'id'>, b: Pick<Card, 'type' | 'id'>) =>
  a.type === b.type && a.id === b.id

/** Keeps a meme from landing right next to its original, as long as another card can go between. */
export function spreadDeck(cards: Card[]): Card[] {
  const rest = [...cards]
  const result: Card[] = []
  while (rest.length) {
    const last = result.at(-1)
    const next = rest.findIndex((c) => c.photoId !== last?.photoId)
    result.push(...rest.splice(Math.max(next, 0), 1))
  }
  return result
}

export function takeCard(deck: Deck, card: Card): Deck {
  const done = deck.done + 1
  return { ...deck, done, cards: deck.cards.filter((c) => !sameCard(c, card)).slice(0, Math.max(0, deck.size - done)) }
}

export const returnCard = (deck: Deck, card: Card): Deck => ({
  ...deck,
  done: Math.max(0, deck.done - 1),
  cards: [card, ...deck.cards.filter((c) => !sameCard(c, card))],
})
