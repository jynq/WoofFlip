import { createClient } from 'npm:@supabase/supabase-js@2'
import { cors, json } from '../_shared/http.ts'

const BATCH = 100

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const token = request.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
  const { data: auth } = await admin.auth.getUser(token)
  if (!auth.user) return json({ error: 'not_allowed' }, 401)

  const { data: files, error } = await admin.rpc('account_files', { p_user: auth.user.id })
  if (error) return json({ error: 'delete_failed' }, 500)
  for (let i = 0; i < files.length; i += BATCH) {
    const { error: storageError } = await admin.storage.from('photos').remove(files.slice(i, i + BATCH))
    if (storageError) return json({ error: 'delete_failed' }, 500)
  }

  const { error: userError } = await admin.auth.admin.deleteUser(auth.user.id)
  if (userError) return json({ error: 'delete_failed' }, 500)
  return json({ deleted: true })
})
