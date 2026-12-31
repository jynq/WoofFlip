import type { CSSProperties } from 'react'
import type { Card, MemeText } from '../backend/types'
import { useI18n } from '../i18n'
import { classicSize } from '../lib/memeText'

type Props = {
  card: Pick<Card, 'image' | 'name' | 'description' | 'focus' | 'meme'>
  /** Shows this text instead of the card's own, for the editor. */
  meme?: MemeText
  className?: string
  eager?: boolean
}

export function Picture({ card, meme, className = '', eager = false }: Props) {
  const { t } = useI18n()
  const text = meme ?? card.meme
  const caption = text ? [text.top, text.bottom].filter(Boolean).join(' ') : ''
  const flat = !meme && card.meme?.flat
  const style = text && !flat ? text.style : ''
  const about = [card.name, card.description].filter(Boolean).join(': ')

  return (
    <span className={`pic ${style} ${flat ? 'flat' : ''} ${className}`}>
      {card.image && (
        <img
          src={card.image}
          alt={flat ? `${about}. ${t.photo.memeText(caption)}` : about}
          style={{ objectPosition: card.focus }}
          draggable={false}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : 'auto'}
        />
      )}
      {text && style === 'classic' && (
        <>
          <b className="line top" style={{ '--size': classicSize(text.top) } as CSSProperties}>
            {text.top}
          </b>
          <b className="line bottom" style={{ '--size': classicSize(text.bottom) } as CSSProperties}>
            {text.bottom}
          </b>
        </>
      )}
      {style && style !== 'classic' && caption && <b className="caption">{caption}</b>}
    </span>
  )
}
