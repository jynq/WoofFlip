import type { Card, KeptMeme } from '../backend/types'
import { drawMeme } from './memePicture'

/** Turns every visible meme into a finished picture, so the original file is no longer needed. */
export const finishMemes = (memes: Card[]): Promise<KeptMeme[]> =>
  Promise.all(
    memes
      .filter((m) => m.status === 'live' && m.meme)
      .map(async (m) => ({ id: m.id, picture: await drawMeme(m.image, m.meme!) })),
  )
