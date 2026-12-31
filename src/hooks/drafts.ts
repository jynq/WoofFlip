import { createContext, useContext, type Dispatch, type SetStateAction } from 'react'
import type { MemeText, NewPhoto } from '../backend/types'

export type PhotoDraft = Omit<NewPhoto, 'picture'> & { picture: Blob | null; preview: string }
export type QuickDraft = { picture: Blob; preview: string; meme: MemeText }
export type MemeDraft = { photoId: string; meme: MemeText }

export const EMPTY_PHOTO: PhotoDraft = {
  picture: null,
  preview: '',
  name: '',
  description: '',
  kind: 'dog',
  breed: '',
  hasPeople: false,
  owns: false,
  licence: false,
  petWet: false,
}
export const EMPTY_MEME: MemeText = { top: '', bottom: '', style: 'classic' }

type Drafts = {
  photo: PhotoDraft
  setPhoto: Dispatch<SetStateAction<PhotoDraft>>
  meme: MemeDraft | null
  setMeme: Dispatch<SetStateAction<MemeDraft | null>>
  quick: QuickDraft | null
  setQuick: Dispatch<SetStateAction<QuickDraft | null>>
}

/** Lives above the screens, so nothing typed is lost while someone creates an account. */
export const DraftsContext = createContext<Drafts | null>(null)

export function useDrafts() {
  const drafts = useContext(DraftsContext)
  if (!drafts) throw new Error('DraftsContext is missing')
  return drafts
}
