// Tells the owner of a photo about a new meme. Without VAPID keys notifications are simply off.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { generateRequestDetails } from 'npm:web-push@4'
import { cors, json } from '../_shared/http.ts'

type Kind = 'dog' | 'cat' | 'other'
type Device = { endpoint: string; p256dh: string; auth: string; lang: string }
type News = { photo: string; name: string; kind: Kind; nick: string; devices: Device[] }
type Texts = { title: Record<Kind, string>; body: (nick: string, name: string) => string }

const TEXTS: Record<string, Texts> = {
  pl: {
    title: {
      dog: 'Ktoś przerobił Twojego psa!',
      cat: 'Ktoś przerobił Twojego kota!',
      other: 'Ktoś przerobił Twoje zdjęcie!',
    },
    body: (nick, name) => `${nick} robi mema ze zdjęcia „${name}”`,
  },
  en: {
    title: {
      dog: 'Someone remixed your dog!',
      cat: 'Someone remixed your cat!',
      other: 'Someone remixed your photo!',
    },
    body: (nick, name) => `${nick} made a meme from “${name}”`,
  },
}

const DAY_SECONDS = 24 * 60 * 60

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors })

  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  const subject = Deno.env.get('VAPID_SUBJECT')
  const on = publicKey && privateKey && subject
  if (request.method === 'GET') return json({ key: on ? publicKey : null })
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!on) return json({ sent: 0 })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const token = request.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
  const { data: auth } = await admin.auth.getUser(token)
  if (!auth.user) return json({ error: 'not_allowed' }, 401)

  const { meme } = await request.json()
  const { data, error } = await admin.rpc('claim_push', { p_meme: meme, p_user: auth.user.id })
  if (error) return json({ error: 'push_failed' }, 500)
  if (!data) return json({ sent: 0 })
  const news = data as News

  const statuses = await Promise.all(
    news.devices.map(async ({ endpoint, p256dh, auth, lang }) => {
      const texts = TEXTS[lang] ?? TEXTS.en
      const payload = { title: texts.title[news.kind], body: texts.body(news.nick, news.name), photo: news.photo }
      try {
        const { headers, body } = generateRequestDetails(
          { endpoint, keys: { p256dh, auth } },
          JSON.stringify(payload),
          { vapidDetails: { subject, publicKey, privateKey }, TTL: DAY_SECONDS },
        )
        const response = await fetch(endpoint, { method: 'POST', headers, body, signal: AbortSignal.timeout(10_000) })
        await response.body?.cancel()
        return response.status
      } catch (error) {
        console.error(error)
        return 0
      }
    }),
  )
  // The browser has dropped these subscriptions, so they will never work again.
  const gone = news.devices.filter((_, i) => statuses[i] === 404 || statuses[i] === 410)
  if (gone.length) await admin.rpc('drop_push', { p_endpoints: gone.map((d) => d.endpoint) })
  return json({ sent: statuses.filter((s) => s >= 200 && s < 300).length })
})
