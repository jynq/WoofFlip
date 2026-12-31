// Automatic filter for new photos and meme texts. Without OPENAI_API_KEY nothing is approved
// automatically: photos simply wait for a moderator.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'
import { cors, json } from '../_shared/http.ts'

type Input = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }

async function findProblems(key: string, input: Input[]): Promise<string[]> {
  const response = await fetch('https://api.openai.com/v1/moderations', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'omni-moderation-latest', input }),
  })
  if (!response.ok) throw new Error(`moderation responded with ${response.status}`)
  const { results } = await response.json()
  return Object.entries(results[0].categories)
    .filter(([, hit]) => hit)
    .map(([name]) => name)
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const key = Deno.env.get('OPENAI_API_KEY')
  if (!key) return json({ reviewed: false })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const token = request.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
  const { data: auth } = await admin.auth.getUser(token)
  if (!auth.user) return json({ error: 'not_allowed' }, 401)

  const { target, id } = await request.json()
  const { data: subject } = await admin.rpc('review_subject', { p_target: target, p_id: id, p_user: auth.user.id })
  if (!subject) return json({ error: 'not_found' }, 404)

  const input: Input[] = [{ type: 'text', text: subject.text || '-' }]
  if (subject.path) {
    const { data: file, error } = await admin.storage.from('photos').download(subject.path)
    if (error) return json({ error: 'review_failed' }, 500)
    const image = encodeBase64(await file.arrayBuffer())
    input.push({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } })
  }

  try {
    const flags = await findProblems(key, input)
    const { error } = await admin.rpc('record_review', { p_target: target, p_id: id, p_flags: flags })
    if (error) throw error
    return json({ reviewed: true })
  } catch (error) {
    console.error(error)
    return json({ error: 'review_failed' }, 502)
  }
})
