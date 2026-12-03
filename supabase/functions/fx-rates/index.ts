// Depo · Edge Function "fx-rates"
// Downloads the latest exchange rates (base USD) from open.er-api.com (free, includes DZD)
// and saves them in public.exchange_rates. Called every 12 h by pg_cron, and by the app
// if the saved rates are too old.
//
// Deploy with "Verify JWT" turned OFF so the scheduler can call it without a key.
// That's safe: it only refreshes public rates, and it does nothing if they are < 1 hour old.

import { createClient } from 'npm:@supabase/supabase-js@2'

const SOURCE = 'https://open.er-api.com/v6/latest/USD'
const MIN_INTERVAL_MS = 60 * 60 * 1000 // 1 hour

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

interface ErApiResponse {
  result: string
  time_last_update_unix: number
  rates: Record<string, number>
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })

  // Skip if refreshed recently (protects the free API and stops abuse)
  const { data: current } = await admin.from('exchange_rates').select('fetched_at').eq('base', 'USD').maybeSingle()
  if (current && Date.now() - new Date(current.fetched_at).getTime() < MIN_INTERVAL_MS) {
    return json({ ok: true, skipped: true, fetched_at: current.fetched_at })
  }

  let data: ErApiResponse
  try {
    const res = await fetch(SOURCE)
    if (!res.ok) return json({ error: `Rate provider returned ${res.status}` }, 502)
    data = await res.json()
  } catch (e) {
    return json({ error: `Could not reach rate provider: ${(e as Error).message}` }, 502)
  }
  if (data.result !== 'success' || typeof data.rates?.DZD !== 'number') {
    return json({ error: 'Unexpected response from rate provider' }, 502)
  }

  const row = {
    base: 'USD',
    rates: data.rates,
    source_updated_at: new Date(data.time_last_update_unix * 1000).toISOString(),
    fetched_at: new Date().toISOString(),
  }
  const { error } = await admin.from('exchange_rates').upsert(row)
  if (error) return json({ error: error.message }, 500)

  return json({ ok: true, currencies: Object.keys(data.rates).length, fetched_at: row.fetched_at })
})
