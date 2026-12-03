// Depo · Edge Function "delete-account"
// Deletes the account of the user who calls it (identified by their login token).
// It needs admin rights (service role key), which is why it runs on Supabase and not in the app.
// Supabase provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY automatically.

import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Not logged in' }, 401)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })

  // Who is calling? (verifies the token; a stranger cannot delete someone else)
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user) return json({ error: 'Not logged in' }, 401)
  const userId = data.user.id

  // Remove their photo files, then the user (the profile row is deleted automatically: ON DELETE CASCADE)
  const { data: files } = await admin.storage.from('avatars').list(userId)
  if (files?.length) await admin.storage.from('avatars').remove(files.map((f) => `${userId}/${f.name}`))

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
  if (deleteError) return json({ error: deleteError.message }, 500)

  return json({ ok: true })
})
