import { createClient, isAuthError, type SupabaseClient } from '@supabase/supabase-js'
import { TERMS_VERSION } from '../lib/legal'
import {
  AppError,
  ERROR_CODES,
  type Backend,
  type Card,
  type ErrorCode,
  type Mine,
  type PhotoDetails,
  type QueueItem,
} from './types'

const BUCKET = 'photos'
const URL_TTL_SECONDS = 60 * 60 * 6

const AUTH_CODES: Record<string, ErrorCode> = {
  email_address_invalid: 'email_invalid',
  email_exists: 'email_taken',
  invalid_credentials: 'invalid_credentials',
  over_email_send_rate_limit: 'too_many_requests',
  over_request_rate_limit: 'too_many_requests',
  user_already_exists: 'email_taken',
  weak_password: 'weak_password',
}

type RawCard = Omit<Card, 'image'> & { path: string | null }

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  const { message = '', name = '', code } = (error ?? {}) as { message?: string; name?: string; code?: string }
  const known = ERROR_CODES.find((c) => c === message)
  if (known) return new AppError(known)
  if (isAuthError(error) && code && AUTH_CODES[code]) return new AppError(AUTH_CODES[code], { cause: error })
  const offline = name === 'AuthRetryableFetchError' || /failed to fetch|networkerror|load failed/i.test(message)
  return new AppError(offline ? 'offline' : 'unknown', { cause: error })
}

type Result = { data: unknown; error: unknown }

/** Throws the error, so what is left is the data of a successful answer. */
async function unwrap<R extends Result>(request: PromiseLike<R>) {
  const { data, error } = await request
  if (error) throw toAppError(error)
  return data as Extract<R, { error: null }>['data']
}

export function createSupabaseBackend(
  url: string,
  key: string,
  client: SupabaseClient = createClient(url, key, { auth: { flowType: 'pkce' } }),
): Backend {
  const call = async <T>(name: string, args?: object): Promise<T> => unwrap(client.rpc(name, args))

  // The bucket is private, so hiding a photo also stops new links to its file.
  // Links are reused until they near expiry, which lets the browser cache the pictures.
  const links = new Map<string, { url: string; until: number }>()
  async function withImages<T extends RawCard>(cards: T[]): Promise<(Omit<T, 'path'> & { image: string })[]> {
    const now = Date.now()
    const paths = [...new Set(cards.flatMap((c) => (c.path ? [c.path] : [])))]
    const missing = paths.filter((p) => (links.get(p)?.until ?? 0) < now)
    if (missing.length) {
      const signed = await unwrap(client.storage.from(BUCKET).createSignedUrls(missing, URL_TTL_SECONDS))
      for (const { path, signedUrl } of signed ?? []) {
        if (path && signedUrl) links.set(path, { url: signedUrl, until: now + (URL_TTL_SECONDS * 1000) / 2 })
      }
    }
    return cards.map(({ path, ...card }) => ({ ...card, image: (path && links.get(path)?.url) || '' }))
  }

  /** A failed clean-up only leaves a file nobody else can open, so it must not undo a finished delete. */
  async function removeFiles(paths: string[]) {
    if (!paths.length) return
    for (let attempt = 0; attempt < 2; attempt++) {
      const { error } = await client.storage.from(BUCKET).remove(paths)
      if (!error) return
    }
  }

  async function upload(folder: 'originals' | 'kept', picture: Blob) {
    const path = `${folder}/${crypto.randomUUID()}.jpg`
    await unwrap(
      client.storage.from(BUCKET).upload(path, picture, { contentType: 'image/jpeg', cacheControl: '31536000' }),
    )
    return path
  }

  const review = async (target: 'photo' | 'meme', id: string) => {
    const { data } = await client.functions.invoke<{ reviewed: boolean }>('review-upload', { body: { target, id } })
    return data?.reviewed ?? false
  }

  /** Voting and reporting need no account, only a session that tells one visitor from another. */
  async function ensureSession() {
    const { data } = await client.auth.getSession()
    if (!data.session) await unwrap(client.auth.signInAnonymously())
  }

  return {
    demo: false,

    async viewer() {
      const { data } = await client.auth.getSession()
      const user = data.session?.user
      const { nick, admin, unread } = await call<{ nick: string | null; admin: boolean; unread: number }>('get_viewer')
      return { signedIn: Boolean(user && !user.is_anonymous), nick, admin, unread }
    },

    async deck(kind) {
      const deck = await call<{ cards: RawCard[]; done: number; size: number }>('get_deck', { p_kind: kind })
      return { ...deck, cards: await withImages(deck.cards) }
    },
    async vote({ type, id }, liked) {
      await ensureSession()
      await call('cast_vote', { p_target: type, p_id: id, p_liked: liked })
    },
    undoVote: ({ type, id }) => call('undo_vote', { p_target: type, p_id: id }),
    ranking: async () => withImages(await call<RawCard[]>('get_ranking')),
    async photo(id) {
      const raw = await call<{ photo: RawCard; memes: RawCard[] }>('get_photo', { p_id: id })
      const [photo, ...memes] = await withImages([raw.photo, ...raw.memes])
      return { photo, memes } as PhotoDetails
    },
    async mine() {
      const raw = await call<Omit<Mine, 'photos' | 'kept' | 'memes'> & Record<'photos' | 'kept' | 'memes', RawCard[]>>(
        'get_mine',
      )
      const [photos, kept, memes] = await Promise.all([raw.photos, raw.kept, raw.memes].map((list) => withImages(list)))
      return { ...raw, photos, kept, memes }
    },
    markNoticesRead: () => call('mark_notices_read'),

    async addPhoto(photo) {
      const path = await upload('originals', photo.picture)
      try {
        const id = await call<string>('add_photo', {
          p_path: path,
          p_name: photo.name,
          p_description: photo.description,
          p_kind: photo.kind,
          p_breed: photo.breed,
          p_has_people: photo.hasPeople,
          p_owns: photo.owns,
          p_licence: photo.licence,
          p_pet_wet: photo.petWet,
          p_terms: TERMS_VERSION,
        })
        if (!(await review('photo', id))) return 'pending'
        return (await call<{ photo: RawCard }>('get_photo', { p_id: id })).photo.status
      } catch (error) {
        const { code } = toAppError(error)
        // Without an answer from the server the row may exist, so the file has to stay.
        if (code !== 'offline' && code !== 'unknown') await removeFiles([path])
        throw error
      }
    },
    async addMeme(photoId, { top, bottom, style, layout = {} }) {
      const id = await call<string>('add_meme', {
        p_photo: photoId,
        p_top: top,
        p_bottom: bottom,
        p_style: style,
        p_layout: layout,
      })
      await review('meme', id)
      // The meme is published either way, so nobody has to wait for the notification.
      void client.functions.invoke('push', { body: { meme: id } })
    },
    setRemixable: (id, on) => call('set_remixable', { p_id: id, p_on: on }),
    withdrawPetWet: (id) => call('withdraw_pet_wet', { p_id: id }),
    async deletePhoto(id, keep) {
      const kept =
        keep && (await Promise.all(keep.map(async (m) => ({ id: m.id, path: await upload('kept', m.picture) }))))
      await removeFiles(await call<string[]>('delete_photo', { p_id: id, p_keep: kept }))
    },
    deleteKeptMemes: async (id) => removeFiles(await call<string[]>('delete_kept_memes', { p_id: id })),
    deleteMeme: async (id) => removeFiles(await call<string[]>('delete_meme', { p_id: id })),

    async report({ type, id }, reason, note) {
      await ensureSession()
      await call('report_content', { p_target: type, p_id: id, p_reason: reason, p_note: note })
    },
    async blockAuthor({ type, id }) {
      await ensureSession()
      await call('block_author', { p_target: type, p_id: id })
    },
    unblock: (nick) => call('unblock', { p_nick: nick }),
    queue: async () => (await withImages(await call<(RawCard & QueueItem)[]>('get_queue'))) as QueueItem[],
    moderate: async ({ type, id }, approve, reason, ban) =>
      removeFiles(
        await call<string[]>('moderate', {
          p_target: type,
          p_id: id,
          p_approve: approve,
          p_reason: reason,
          p_ban: ban,
        }),
      ),

    async pushKey() {
      const { data } = await client.functions.invoke<{ key: string | null }>('push', { method: 'GET' })
      return data?.key ?? null
    },
    savePush: ({ endpoint, keys }, lang) =>
      call('save_push', { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth, p_lang: lang }),
    removePush: (endpoint) => call('remove_push', { p_endpoint: endpoint }),

    async signUp({ nick, email, password, adult }) {
      if (!(await call<boolean>('nick_available', { p_nick: nick }))) throw new AppError('nick_taken')
      const { data } = await client.auth.getSession()
      if (data.session?.user.is_anonymous) {
        // Turns the guest into a full account, so earlier votes stay with it.
        const { user } = await unwrap(client.auth.updateUser({ email, password }))
        if (user?.is_anonymous !== false) return 'confirm'
        await unwrap(client.auth.refreshSession())
      } else {
        const { session } = await unwrap(client.auth.signUp({ email, password }))
        if (!session) return 'confirm'
      }
      await call('create_profile', { p_nick: nick, p_adult: adult, p_terms: TERMS_VERSION })
      return 'done'
    },
    chooseNick: (nick, adult) => call('create_profile', { p_nick: nick, p_adult: adult, p_terms: TERMS_VERSION }),
    async signIn(email, password) {
      await unwrap(client.auth.signInWithPassword({ email, password }))
    },
    async signOut() {
      await client.auth.signOut({ scope: 'local' })
    },
    async sendPasswordReset(email) {
      const redirectTo = `${location.origin}${location.pathname}`
      await unwrap(client.auth.resetPasswordForEmail(email, { redirectTo }))
    },
    async setPassword(password) {
      await unwrap(client.auth.updateUser({ password }))
    },
    onPasswordRecovery(callback) {
      const { data } = client.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') callback()
      })
      return () => data.subscription.unsubscribe()
    },
    async deleteAccount() {
      const { error } = await client.functions.invoke('delete-account', { method: 'POST' })
      if (error) throw new AppError('delete_failed', { cause: error })
      await client.auth.signOut({ scope: 'local' })
    },
  }
}
