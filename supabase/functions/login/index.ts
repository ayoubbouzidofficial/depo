// Depo · Edge Function "login"
// Log in with a USERNAME (the app logs in with an email directly).
// The username is turned into the account's email here, on the server, with the service role,
// so emails are never sent to the app. Returns the session tokens only.
//
// Deploy with "Verify JWT" OFF (people calling it are not logged in yet).
// Uses the automatic secrets SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// Rate limits (sliding 15-minute window)
const WINDOW_MS = 15 * 60 * 1000
const MAX_PER_IP = 20
const MAX_PER_USERNAME = 8

const WRONG = { error: 'wrong_credentials' } // always the same message: never says which part was wrong

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const body = await req.json().catch(() => ({}))
  const username = String(body?.username ?? '').trim().toLowerCase()
  const password = String(body?.password ?? '')
  if (!/^[a-z0-9_]{3,20}$/.test(username) || !password) return json(WRONG, 400)

  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'

  // --- Rate limiting ---
  const since = new Date(Date.now() - WINDOW_MS).toISOString()
  const [byIp, byUser] = await Promise.all([
    admin.from('login_attempts').select('id', { count: 'exact', head: true }).eq('ip', ip).eq('success', false).gte('created_at', since),
    admin.from('login_attempts').select('id', { count: 'exact', head: true }).eq('identifier', username).eq('success', false).gte('created_at', since),
  ])
  if ((byIp.count ?? 0) >= MAX_PER_IP || (byUser.count ?? 0) >= MAX_PER_USERNAME) {
    return json({ error: 'too_many_attempts' }, 429)
  }
  if (Math.random() < 0.05) await admin.rpc('prune_login_attempts')

  // --- Username → email (server only) ---
  const { data: email } = await admin.rpc('email_for_username', { p_username: username })

  let session = null
  if (typeof email === 'string' && email) {
    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    if (!error && data.session) session = data.session
  }

  await admin.from('login_attempts').insert({ ip, identifier: username, success: !!session })
  if (!session) {
    // Small delay so failures cost the same time whether the username exists or not
    await new Promise((r) => setTimeout(r, 300 + Math.random() * 300))
    return json(WRONG, 401)
  }
  return json({ access_token: session.access_token, refresh_token: session.refresh_token })
})
