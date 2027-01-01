import { useRef } from 'react'
import type { Credit, MemeText } from '../backend/types'
import { useToast } from '../components/toast'
import { useI18n } from '../i18n'
import { LICENCES } from '../lib/licence'
import { drawMeme } from '../lib/memePicture'
import { downloadMeme, shareLink, shareMeme, SITE } from '../lib/share'
import { useAction } from './queries'

type Source = {
  image: string
  name: string
  meme: MemeText | null
  /** Null when nobody else can open the photo. */
  photoId: string | null
  /** Named on the picture when the licence of the photo asks for it. */
  credit?: Credit | null
}

/** Downloading a finished meme and passing it on with a link to the app. */
export function useMemeFile({ image, name, meme, photoId, credit }: Source) {
  const { t } = useI18n()
  const toast = useToast()
  const last = useRef<{ key: string; picture: Promise<Blob> } | null>(null)
  const link = shareLink(photoId)
  const watermark = [SITE, credit && `${t.photo.credit} ${credit.author}, ${LICENCES[credit.licence].name}`]
    .filter(Boolean)
    .join(' · ')

  // Some browsers open the share sheet only right after a tap. If drawing took too long,
  // the picture is ready for the second tap.
  const draw = async () => {
    const key = JSON.stringify([image, meme])
    if (last.current?.key !== key) last.current = { key, picture: drawMeme(image, meme, { watermark }) }
    try {
      return await last.current.picture
    } catch (error) {
      last.current = null
      throw error
    }
  }
  const save = useAction(async () => downloadMeme(await draw(), name))
  const share = useAction(async () => shareMeme(await draw(), name, t.share.text(link)), {
    after: (result) => {
      if (result === 'failed') toast(t.share.again)
    },
  })
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link)
      toast(t.share.copied)
    } catch {
      // Without access to the clipboard the address can at least be read.
      toast(link)
    }
  }
  return { save, share, copyLink }
}
