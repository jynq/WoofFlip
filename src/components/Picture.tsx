import { useState, type CSSProperties, type ReactNode } from 'react'
import type { Card, MemeText, Spot } from '../backend/types'
import { useI18n } from '../i18n'
import { isPlaced, stickersOf, type Part } from '../lib/layout'
import { classicSize } from '../lib/memeText'
import { STICKER_WIDTH, stickerUrl } from '../lib/stickers'
import { Movable, type Editing } from './Movable'

type Props = {
  card: Pick<Card, 'image' | 'name' | 'description' | 'focus' | 'meme'>
  /** Shows this text instead of the card's own, for the editor. */
  meme?: MemeText
  editing?: Editing
  className?: string
  eager?: boolean
}

export function Picture({ card, meme, editing, className = '', eager = false }: Props) {
  const { t } = useI18n()
  const [ratio, setRatio] = useState(1)
  const text = meme ?? card.meme
  const caption = text ? [text.top, text.bottom].filter(Boolean).join(' ') : ''
  const flat = !meme && card.meme?.flat
  const style = text && !flat ? text.style : ''
  const about = [card.name, card.description].filter(Boolean).join(': ')
  // Things placed by hand belong to a spot on the photo, so the photo is never cropped under them.
  const free = Boolean(style && text && (editing || isPlaced(text)))
  const measure = (img: HTMLImageElement | null) => {
    if (img?.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight)
  }

  /** On screen a part is plain text or a picture, in the editor it can also be picked up. */
  const part = (id: Part, label: string, classes: string, css: CSSProperties, content: ReactNode) =>
    editing ? (
      <Movable key={id} part={id} editing={editing} label={label} className={classes} style={css}>
        {content}
      </Movable>
    ) : (
      <b key={id} className={classes} style={css}>
        {content}
      </b>
    )
  const line = (edge: 'top' | 'bottom') =>
    text?.[edge] &&
    part(
      edge,
      t.meme.partText(text[edge]),
      `line ${edge} ${text.layout?.[edge] ? 'placed' : ''}`,
      vars(text.layout?.[edge], classicSize(text[edge])),
      text[edge],
    )

  const image = card.image && (
    <img
      ref={free ? measure : undefined}
      src={card.image}
      alt={flat ? `${about}. ${t.photo.memeText(caption)}` : about}
      style={{ objectPosition: card.focus ?? undefined }}
      onLoad={(e) => free && measure(e.currentTarget)}
      draggable={false}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : 'auto'}
    />
  )
  const overlay = text && style && (
    <>
      {style === 'classic' && line('top')}
      {style === 'classic' && line('bottom')}
      {style === 'bubble' &&
        caption &&
        part(
          'top',
          t.meme.partText(caption),
          `caption ${text.layout?.top ? 'placed' : ''}`,
          vars(text.layout?.top),
          caption,
        )}
      {stickersOf(text).map((sticker, i) =>
        part(
          i,
          t.meme.stickers[sticker.name],
          'sticker',
          { ...vars(sticker, STICKER_WIDTH), rotate: `${sticker.turn}deg` },
          <img src={stickerUrl(sticker.name)} alt={editing ? '' : t.meme.stickers[sticker.name]} draggable={false} />,
        ),
      )}
    </>
  )

  return (
    <span
      className={`pic ${style} ${flat ? 'flat' : ''} ${free ? 'free' : ''} ${className}`}
      style={free ? ({ '--ratio': ratio } as CSSProperties) : undefined}
    >
      {free ? (
        <span className="window">
          <span className="stage">
            {image}
            {overlay}
          </span>
        </span>
      ) : (
        <>
          {image}
          {overlay}
        </>
      )}
      {text && style === 'label' && caption && (
        <b className="caption" style={vars(text.layout?.top)}>
          {caption}
        </b>
      )}
    </span>
  )
}

const vars = (spot: Spot | undefined, base = 1) =>
  ({ '--x': spot?.x, '--y': spot?.y, '--size': base * (spot?.size ?? 1) }) as CSSProperties
