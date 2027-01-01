import type { LinkCode } from '../lib/linkCode'
import type { StickerName } from '../lib/stickers'

export type Kind = 'dog' | 'cat' | 'other'
export type MemeStyle = 'classic' | 'bubble' | 'label'
export type Status = 'pending' | 'live' | 'hidden'
export type TargetType = 'photo' | 'meme'

export const KINDS: Kind[] = ['dog', 'cat', 'other']
export const MEME_STYLES: MemeStyle[] = ['classic', 'bubble', 'label']
export const REPORT_REASONS = ['stolen', 'person', 'cruelty', 'adult', 'hate', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

/** Where the middle of an element sits, in percent of the photo. A size of 1 is the usual one. */
export type Spot = { x: number; y: number; size: number }
export type Sticker = Spot & { name: StickerName; turn: number }
/** Only what was changed by hand. Text without a spot stays where its style puts it. */
export type MemeLayout = { top?: Spot; bottom?: Spot; stickers?: Sticker[] }
export type MemeText = { top: string; bottom: string; style: MemeStyle; layout?: MemeLayout }

export type Licence = 'cc-by' | 'cc0' | 'public-domain'
export type Credit = { author: string; url: string; licence: Licence }

/** One thing people can vote on: an original photo or a meme made from it. */
export type Card = {
  type: TargetType
  id: string
  photoId: string
  name: string
  description: string
  kind: Kind
  breed: string | null
  image: string
  /** Focal point for cropping, as a CSS object-position. */
  focus?: string | null
  author: string | null
  /** Who took a starter photo and where it comes from. Photos added by people have none. */
  credit?: Credit | null
  mine: boolean
  likes: number
  remixes: number
  remixable: boolean
  petWet: boolean
  sourceDeleted: boolean
  status: Status
  /** `flat` means the text is already part of the picture. */
  meme?: MemeText & { flat: boolean }
}

export type Target = Pick<Card, 'type' | 'id'>

/** `access` is false for someone whose account belongs only to another app on the same server. */
export type Viewer = { signedIn: boolean; access: boolean; nick: string | null; admin: boolean; unread: number }
export type Deck = { cards: Card[]; done: number; size: number }
export type PhotoDetails = { photo: Card; memes: Card[] }

export type Notice = {
  id: number
  kind: 'remix' | 'photo_approved' | 'photo_removed' | 'meme_removed' | 'meme_source_deleted'
  photoId: string | null
  at: string
  unread: boolean
  name?: string
  nick?: string
  reason?: string
}

export type Mine = { photos: Card[]; kept: Card[]; memes: Card[]; notices: Notice[]; blocked: string[] }

export type NewPhoto = {
  picture: Blob
  name: string
  description: string
  kind: Kind
  breed: string
  hasPeople: boolean
  owns: boolean
  licence: boolean
  petWet: boolean
}

export type KeptMeme = { id: string; picture: Blob }
export type QueueItem = Card & { people: boolean; reports: { reason: ReportReason; note: string }[] }

export const ERROR_CODES = [
  'adult_required',
  'consent_required',
  'delete_failed',
  'invalid_credentials',
  'limit_reached',
  'link_invalid',
  'nick_invalid',
  'nick_taken',
  'no_access',
  'no_account',
  'not_allowed',
  'not_found',
  'offline',
  'picture_too_small',
  'picture_unreadable',
  'reason_required',
  'remixes_off',
  'text_required',
  'too_many_requests',
  'unknown',
  'weak_password',
] as const
export type ErrorCode = (typeof ERROR_CODES)[number]

export class AppError extends Error {
  code: ErrorCode
  constructor(code: ErrorCode, options?: ErrorOptions) {
    super(code, options)
    this.code = code
  }
}

export interface Backend {
  /** True when everything lives only in this browser. */
  demo: boolean
  viewer(): Promise<Viewer>
  deck(kind: Kind | null): Promise<Deck>
  vote(target: Target, liked: boolean): Promise<void>
  undoVote(target: Target): Promise<void>
  ranking(): Promise<Card[]>
  photo(id: string): Promise<PhotoDetails>
  mine(): Promise<Mine>
  markNoticesRead(): Promise<void>

  /** Resolves to the status the photo starts with. */
  addPhoto(photo: NewPhoto): Promise<Status>
  addMeme(photoId: string, meme: MemeText): Promise<void>
  setRemixable(photoId: string, on: boolean): Promise<void>
  withdrawPetWet(photoId: string): Promise<void>
  /** The original always goes. `keep` holds finished pictures of the memes that stay, or null to delete them all. */
  deletePhoto(photoId: string, keep: KeptMeme[] | null): Promise<void>
  deleteKeptMemes(photoId: string): Promise<void>
  deleteMeme(memeId: string): Promise<void>

  report(target: Target, reason: ReportReason, note: string): Promise<void>
  blockAuthor(target: Target): Promise<void>
  unblock(nick: string): Promise<void>
  queue(): Promise<QueueItem[]>
  moderate(target: Target, approve: boolean, reason: string, ban: boolean): Promise<void>

  /** The key that push subscriptions are made for, or null when this server sends none. */
  pushKey(): Promise<string | null>
  savePush(subscription: PushSubscriptionJSON, lang: string): Promise<void>
  removePush(endpoint: string): Promise<void>

  chooseNick(nick: string, adult: boolean): Promise<void>
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  /** Uses up the code of an invitation or a password link, and signs the person in. */
  openLink(link: LinkCode): Promise<void>
  setPassword(password: string): Promise<void>
  /** Called when the session ends, here or because it expired. */
  onSignedOut(callback: () => void): void
  /** Deletes everything in WoofFlip. The sign-in itself stays, because other apps may use it. */
  deleteData(): Promise<void>
}
