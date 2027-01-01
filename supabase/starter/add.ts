// Puts the sample photos into the real bucket and prints the SQL that adds them and their memes.
// Running it again changes nothing. Usage is in the README.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { SAMPLES } from '../../src/backend/demo/samples.ts'

const LANG = 'pl'
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error('SUPABASE_URL or SUPABASE_SECRET_KEY is not set')

/** The same name always gives the same id, so nothing is added twice. */
function idOf(name: string) {
  const hex = createHash('sha256').update(`woofflip starter ${name}`).digest('hex')
  return [hex.slice(0, 8), hex.slice(8, 12), `8${hex.slice(13, 16)}`, `8${hex.slice(17, 20)}`, hex.slice(20, 32)].join(
    '-',
  )
}
const text = (value: string) => `'${value.replaceAll("'", "''")}'`

async function upload(sample: string, path: string) {
  const picture = await readFile(new URL(`../../public/samples/${sample}.webp`, import.meta.url))
  const response = await fetch(`${SUPABASE_URL}/storage/v1/object/woofflip/${path}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_SECRET_KEY!,
      Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'max-age=31536000',
      'x-upsert': 'true',
    },
    body: new Uint8Array(await sharp(picture).jpeg({ quality: 88 }).toBuffer()),
  })
  if (!response.ok) throw new Error(`${sample}: ${response.status} ${await response.text()}`)
}

const photos: string[] = []
const memes: string[] = []
for (const { id, name, kind, focus, description, credit, memes: made } of SAMPLES) {
  const path = `originals/${idOf(`file ${id}`)}.jpg`
  await upload(id, path)
  const photo = [
    idOf(id),
    path,
    name,
    description[LANG],
    kind,
    focus,
    credit.author,
    credit.url,
    credit.licence ?? 'cc-by',
    'starter',
  ]
  // Older than anything people add, so their content comes first in the deck.
  photos.push(`(${photo.map(text).join(', ')}, 'live', now() - interval '30 days')`)
  for (const { id: memeId, top, bottom, style } of made) {
    const meme = [idOf(memeId), idOf(id), top[LANG], bottom[LANG], style]
    memes.push(`(${meme.map(text).join(', ')}, now() - interval '30 days')`)
  }
}

console.log(`begin;
insert into woofflip_private.photos
  (id, path, name, description, kind, focus, credit_author, credit_url, credit_licence, terms_version, status, created_at)
values
${photos.join(',\n')}
on conflict (id) do nothing;
insert into woofflip_private.memes (id, photo_id, top_text, bottom_text, style, created_at)
values
${memes.join(',\n')}
on conflict (id) do nothing;
commit;`)
