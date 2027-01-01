import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useBackend } from '../backend'
import { KINDS, type Card, type Deck, type Kind } from '../backend/types'
import { Icon } from '../components/Icon'
import { Picture } from '../components/Picture'
import { Screen } from '../components/Shell'
import { Loaded } from '../components/States'
import { SwipeCard, type SwipeHandle } from '../components/SwipeCard'
import { useToast } from '../components/toast'
import { errorCode, useDeck } from '../hooks/queries'
import { go, href } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import { returnCard, spreadDeck, takeCard } from '../lib/deck'

const cardKey = (card: Card) => `${card.type}-${card.id}`

export function Vote() {
  const { t } = useI18n()
  const backend = useBackend()
  const queries = useQueryClient()
  const toast = useToast()
  const [kind, setKind] = useState<Kind | null>(null)
  const [last, setLast] = useState<Card | null>(null)
  const query = useDeck(kind)
  const top = useRef<SwipeHandle>(null)
  // Requests go out one after another, so an undo can never overtake its vote.
  const sending = useRef<Promise<unknown>>(Promise.resolve())

  const updateDecks = (change: (deck: Deck, kind: Kind | null) => Deck) => {
    for (const [key, deck] of queries.getQueriesData<Deck>({ queryKey: ['deck'] })) {
      if (deck) queries.setQueryData(key, change(deck, key[1] as Kind | null))
    }
  }
  const send = (request: () => Promise<void>) => {
    sending.current = sending.current.then(request).then(
      () => queries.invalidateQueries({ queryKey: ['content'] }),
      (error) => {
        toast(t.errors[errorCode(error)])
        setLast(null)
        return queries.invalidateQueries({ queryKey: ['deck'] })
      },
    )
  }
  const vote = (card: Card, liked: boolean) => {
    updateDecks((deck) => takeCard(deck, card))
    setLast(card)
    send(() => backend.vote(card, liked))
  }
  const undo = () => {
    if (!last) return
    updateDecks((deck, deckKind) =>
      deckKind === null || deckKind === last.kind
        ? returnCard(deck, last)
        : { ...deck, done: Math.max(0, deck.done - 1) },
    )
    setLast(null)
    send(() => backend.undoVote(last))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
      if (e.key === 'ArrowRight') top.current?.fly(true)
      if (e.key === 'ArrowLeft') top.current?.fly(false)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  return (
    <Screen title={t.vote.title} tab="vote" plain>
      <div className="chips" role="group" aria-label={t.vote.filterLabel}>
        {[null, ...KINDS].map((k) => (
          <button key={k ?? 'all'} type="button" aria-pressed={k === kind} onClick={() => setKind(k)}>
            {k ? t.vote.filters[k] : t.vote.all}
          </button>
        ))}
      </div>
      <Loaded query={query}>
        {(deck) => {
          const cards = spreadDeck(deck.cards)
          const current = cards[0]
          const finished = deck.done >= deck.size
          return (
            <>
              <div className="deck">
                {!current && (
                  <div className="empty">
                    <h2>{finished ? t.vote.doneTitle : t.vote.emptyTitle}</h2>
                    <p>{finished ? t.vote.doneText : t.vote.emptyText}</p>
                    <a className="cta" href={href('/top')}>
                      {t.vote.toRanking}
                    </a>
                    <a className="ghost" href={href('/add')}>
                      {t.vote.toAdd}
                    </a>
                    <a className="link center" href={href('/meme')}>
                      {t.quick.title}
                    </a>
                  </div>
                )}
                {cards
                  .slice(1, 3)
                  .map((card, i) => (
                    <article key={cardKey(card)} className={`card behind-${i + 1}`} aria-hidden="true">
                      <Picture card={card} eager />
                      <CardText card={card} />
                    </article>
                  ))
                  .reverse()}
                {current && (
                  <SwipeCard
                    key={cardKey(current)}
                    ref={top}
                    onVote={(liked) => vote(current, liked)}
                    onTap={() => go(`/photo/${current.photoId}`)}
                  >
                    <Picture card={current} eager />
                    <CardText card={current} link />
                    <span className="stamp yes" aria-hidden="true">
                      {t.vote.yes}
                    </span>
                    <span className="stamp no" aria-hidden="true">
                      {t.vote.no}
                    </span>
                  </SwipeCard>
                )}
              </div>
              <p className="progress">{t.vote.progress(Math.min(deck.done, deck.size), deck.size)}</p>
              <div className="acts">
                <button
                  type="button"
                  className="round small"
                  disabled={!last}
                  onClick={undo}
                  aria-label={t.vote.undo}
                  title={t.vote.undo}
                >
                  <Icon name="undo" />
                </button>
                <button
                  type="button"
                  className="round no"
                  disabled={!current}
                  onClick={() => top.current?.fly(false)}
                  aria-label={t.vote.no}
                  title={t.vote.no}
                >
                  <Icon name="close" size={32} />
                </button>
                <button
                  type="button"
                  className="round yes"
                  disabled={!current}
                  onClick={() => top.current?.fly(true)}
                  aria-label={t.vote.yes}
                  title={t.vote.yes}
                >
                  <Icon name="heart" size={32} />
                </button>
                <button
                  type="button"
                  className="round small"
                  disabled={!current?.remixable}
                  onClick={() => current && go(`/photo/${current.photoId}/meme`)}
                  aria-label={t.vote.makeMeme}
                  title={t.vote.makeMeme}
                >
                  <Icon name="text" />
                </button>
              </div>
            </>
          )
        }}
      </Loaded>
    </Screen>
  )
}

function CardText({ card, link = false }: { card: Card; link?: boolean }) {
  const { t } = useI18n()
  return (
    <div className="who">
      <h2>
        {link ? (
          <a
            href={href(`/photo/${card.photoId}`)}
            aria-label={t.vote.open(card.name)}
            draggable={false}
            onClick={(e) => e.detail > 0 && e.preventDefault()}
          >
            {card.name}
          </a>
        ) : (
          card.name
        )}
      </h2>
      <p>
        {card.description}
        {card.credit && (
          <small>
            {t.photo.credit} {card.credit.author}
          </small>
        )}
      </p>
      <span className="count">{card.sourceDeleted ? t.vote.sourceGone : t.vote.remixes(card.remixes)}</span>
    </div>
  )
}
