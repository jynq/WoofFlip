import { useEffect, useRef, useState } from 'react'
import { MEME_STYLES, type Card, type MemeText, type Spot, type Sticker } from '../backend/types'
import { useI18n } from '../i18n'
import {
  addSticker,
  changePart,
  changeStyle,
  partOf,
  removeSticker,
  resetText,
  SIZES,
  stickersOf,
  type Part,
} from '../lib/layout'
import { ARROWS, placeOf } from '../lib/place'
import { MAX_STICKERS, STICKERS, stickerUrl } from '../lib/stickers'
import { Field, Range, Segments } from './fields'
import { Icon } from './Icon'
import { Picture } from './Picture'

type Props = {
  card: Pick<Card, 'image' | 'name' | 'description' | 'meme'>
  meme: MemeText
  onChange: (meme: MemeText) => void
}

/** The whole meme editor without its buttons for publishing and sharing. */
export function MemeTools({ card, meme, onChange }: Props) {
  const { t } = useI18n()
  const picture = useRef<HTMLDivElement>(null)
  const palette = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<Part | null>(null)
  const classic = meme.style === 'classic'
  const stickers = stickersOf(meme)
  const joined = [meme.top, meme.bottom].filter(Boolean).join(' ')

  const textOf = (part: 'top' | 'bottom') => (classic ? meme[part] : part === 'top' ? joined : '')
  const exists = (part: Part) => (typeof part === 'number' ? part < stickers.length : textOf(part) !== '')
  const selected = picked !== null && exists(picked) ? picked : null
  // The strip is part of the frame, so only its text can grow.
  const movable = selected !== null && (typeof selected === 'number' || meme.style !== 'label')

  useEffect(() => {
    void document.fonts?.load('20px Anton')
  }, [])

  /** A text without a spot of its own is measured where its style has put it. */
  const spotOf = (part: Part): Spot | Sticker => {
    const spot = partOf(meme, part)
    if (spot) return spot
    const element = picture.current?.querySelector(`[data-part="${part}"]`)
    return { ...(element ? placeOf(element) : { x: 50, y: 50 }), size: 1 }
  }
  const update = (part: Part, change: Partial<Sticker>) =>
    onChange(changePart(meme, part, { ...spotOf(part), ...change }))
  const remove = (part: Part) => {
    if (typeof part !== 'number') return onChange(resetText(meme, part))
    onChange(removeSticker(meme, part))
    setPicked(null)
    palette.current?.focus()
  }
  const typed = (field: 'top' | 'bottom'): Part => (classic ? field : 'top')

  const spot = selected === null ? undefined : partOf(meme, selected)
  return (
    <>
      <div ref={picture}>
        <Picture
          card={card}
          meme={meme}
          className="hero"
          eager
          editing={{ selected, onSelect: setPicked, onMove: (part, x, y) => update(part, { x, y }), onRemove: remove }}
        />
      </div>
      {selected === null ? (
        <p className="small dim center">{t.meme.moveHint}</p>
      ) : (
        <div className="panel adjust" role="group" aria-label={t.meme.adjust}>
          <strong>
            {typeof selected === 'number'
              ? t.meme.stickers[stickers[selected].name]
              : t.meme.partText(textOf(selected))}
          </strong>
          <Range
            id="part-size"
            label={t.meme.size}
            {...(typeof selected === 'number' ? SIZES.sticker : SIZES.text)}
            step={0.05}
            value={spot?.size ?? 1}
            text={`${Math.round((spot?.size ?? 1) * 100)}%`}
            onChange={(size) => update(selected, { size })}
          />
          {typeof selected === 'number' && (
            <Range
              id="part-turn"
              label={t.meme.turn}
              min={-180}
              max={180}
              step={5}
              value={stickers[selected].turn}
              text={`${stickers[selected].turn}°`}
              onChange={(turn) => update(selected, { turn })}
            />
          )}
          <div className="moves">
            {movable &&
              (['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'] as const).map((arrow) => (
                <button
                  key={arrow}
                  type="button"
                  className="icon"
                  aria-label={t.meme.move[arrow]}
                  title={t.meme.move[arrow]}
                  onClick={() => {
                    const { x, y } = spotOf(selected)
                    const [dx, dy] = ARROWS[arrow]
                    update(selected, { x: x + dx, y: y + dy })
                  }}
                >
                  <Icon name={arrow} />
                </button>
              ))}
            <button type="button" className="link" onClick={() => remove(selected)}>
              {typeof selected === 'number' ? t.meme.removeSticker : t.meme.reset}
            </button>
          </div>
          <span className="vh" aria-live="polite">
            {movable && spot && t.meme.position(Math.round(spot.x), Math.round(spot.y))}
          </span>
        </div>
      )}
      <div ref={palette} className="palette" role="group" aria-label={t.meme.addSticker} tabIndex={-1}>
        {STICKERS.map((name) => (
          <button
            key={name}
            type="button"
            disabled={stickers.length >= MAX_STICKERS}
            aria-label={t.meme.stickers[name]}
            title={t.meme.stickers[name]}
            onClick={() => {
              onChange(addSticker(meme, name))
              setPicked(stickers.length)
            }}
          >
            <img src={stickerUrl(name)} alt="" />
          </button>
        ))}
      </div>
      <Segments
        label={t.meme.style}
        options={MEME_STYLES}
        names={t.meme.styles}
        value={meme.style}
        onChange={(style) => {
          onChange(changeStyle(meme, style))
          if (picked === 'bottom') setPicked('top')
        }}
      />
      <Field
        id="meme-top"
        label={classic ? t.meme.top : t.meme.text}
        value={meme.top}
        maxLength={60}
        onFocus={() => setPicked(typed('top'))}
        onChange={(top) => onChange({ ...meme, top })}
      />
      <Field
        id="meme-bottom"
        label={classic ? t.meme.bottom : t.meme.text2}
        value={meme.bottom}
        maxLength={60}
        onFocus={() => setPicked(typed('bottom'))}
        onChange={(bottom) => onChange({ ...meme, bottom })}
      />
      <div className="ideas" role="group" aria-label={t.meme.ideas}>
        {t.meme.ideaList.map(([top, bottom]) => (
          <button key={top} type="button" onClick={() => onChange({ ...meme, top, bottom })}>
            {top} {bottom}
          </button>
        ))}
      </div>
    </>
  )
}
