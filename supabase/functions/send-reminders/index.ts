// Depo · Edge Function "send-reminders"
// Two ways to call it:
//  1. pg_cron, every hour, with header "x-cron-secret" → reminds everyone whose reminder is due
//     and who owes someone money.
//  2. A logged-in user with body {"test": true} → sends a test notification to their own devices.
//
// Deploy with "Verify JWT" OFF (the function checks the secret / login itself).
// Secrets to set (Edge Functions → Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET.

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const HOURS: Record<string, number> = { twice_daily: 12, daily: 24, weekly: 168 }
const SLACK_MS = 5 * 60 * 1000 // the hourly job may run a little early/late

type Lang = 'en' | 'fr' | 'ar' | 'es' | 'it'
const TEXT: Record<Lang, { title: string; one: string; many: string; more: string; testTitle: string; testBody: string }> = {
  en: { title: 'Depo reminder', one: 'You owe {name} {amount}.', many: 'You owe {count} people: {list}.', more: '{n} more', testTitle: 'Depo', testBody: 'Notifications are working on this device.' },
  fr: { title: 'Rappel Depo', one: 'Vous devez {amount} à {name}.', many: 'Vous devez de l’argent à {count} personnes : {list}.', more: '{n} de plus', testTitle: 'Depo', testBody: 'Les notifications fonctionnent sur cet appareil.' },
  ar: { title: 'تذكير من Depo', one: 'أنت مدين لـ {name} بـ {amount}.', many: 'أنت مدين لـ {count} أشخاص: {list}.', more: '{n} آخرين', testTitle: 'Depo', testBody: 'الإشعارات تعمل على هذا الجهاز.' },
  es: { title: 'Recordatorio de Depo', one: 'Debes {amount} a {name}.', many: 'Debes dinero a {count} personas: {list}.', more: '{n} más', testTitle: 'Depo', testBody: 'Las notificaciones funcionan en este dispositivo.' },
  it: { title: 'Promemoria Depo', one: 'Devi {amount} a {name}.', many: 'Devi soldi a {count} persone: {list}.', more: 'altri {n}', testTitle: 'Depo', testBody: 'Le notifiche funzionano su questo dispositivo.' },
}
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''))

function money(amount: number, currency: string, lang: string) {
  const loc = lang === 'ar' ? 'ar-DZ' : lang
  let d = 2
  try {
    d = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
  } catch { /* keep 2 */ }
  return `${new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d }).format(amount)} ${currency}`
}

interface Debt { other_id: string; other_name: string; currency: string; amount: number }

function reminderText(debts: Debt[], lang: Lang) {
  const T = TEXT[lang] ?? TEXT.en
  const people = new Set(debts.map((d) => d.other_id))
  if (people.size === 1) {
    const amounts = debts.map((d) => money(Number(d.amount), d.currency, lang)).join(' + ')
    return { title: T.title, body: fill(T.one, { name: debts[0].other_name, amount: amounts }) }
  }
  const parts = debts.slice(0, 3).map((d) => `${d.other_name} ${money(Number(d.amount), d.currency, lang)}`)
  if (debts.length > 3) parts.push(fill(T.more, { n: debts.length - 3 }))
  return { title: T.title, body: fill(T.many, { count: people.size, list: parts.join(', ') }) }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')
  const subject = Deno.env.get('VAPID_SUBJECT')
  if (!vapidPublic || !vapidPrivate || !subject) return json({ error: 'VAPID secrets are not set' }, 500)
  webpush.setVapidDetails(subject, vapidPublic, vapidPrivate)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })

  /** Sends to every device of a user; forgets devices the browser says are gone; records the result per device. */
  async function sendToUser(userId: string, payload: { title: string; body: string; url: string; tag: string }) {
    const { data: subs } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId)
    let sent = 0
    const errors: { status: number | null; message: string; endpoint: string }[] = []
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 6 * 3600, urgency: 'high' })
        sent++
        await admin.from('push_subscriptions').update({ last_success_at: new Date().toISOString(), last_error: null }).eq('id', s.id)
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode ?? null
        const message = String((e as { body?: string }).body || (e as Error).message || 'error').slice(0, 300)
        errors.push({ status: code, message, endpoint: new URL(s.endpoint).host })
        if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id)
        else {
          console.error('push failed', code, message)
          await admin.from('push_subscriptions').update({ last_error: `${code ?? ''} ${message}`.trim() }).eq('id', s.id)
        }
      }
    }
    return { devices: subs?.length ?? 0, sent, errors }
  }

  const body = await req.json().catch(() => ({}))
  const cronSecret = Deno.env.get('CRON_SECRET')
  const isCron = !!cronSecret && req.headers.get('x-cron-secret') === cronSecret

  // --- Mode 2: test notification for the logged-in user ---
  if (!isCron) {
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
    if (!body?.test || !token) return json({ error: 'Not allowed' }, 401)
    const { data, error } = await admin.auth.getUser(token)
    if (error || !data.user) return json({ error: 'Not logged in' }, 401)
    const { data: prof } = await admin.from('profiles').select('language').eq('id', data.user.id).single()
    const T = TEXT[(prof?.language as Lang) ?? 'en'] ?? TEXT.en
    const result = await sendToUser(data.user.id, { title: T.testTitle, body: T.testBody, url: '/settings/notifications', tag: 'depo-test' })
    // Does the app's public key (VITE_VAPID_PUBLIC_KEY) match this function's? A mismatch = every push is refused.
    const keyMatches = typeof body.publicKey === 'string' ? body.publicKey.replace(/=+$/, '') === vapidPublic.replace(/=+$/, '') : null
    return json({ ok: true, keyMatches, cronSecretSet: !!cronSecret, ...result })
  }

  // --- Mode 1: hourly job ---
  const { data: settings, error } = await admin
    .from('reminder_settings')
    .select('user_id, frequency, custom_hours, last_sent_at')
    .eq('enabled', true)
  if (error) return json({ error: error.message }, 500)

  const now = Date.now()
  let checked = 0
  let notified = 0
  for (const s of settings ?? []) {
    const hours = s.frequency === 'custom' ? s.custom_hours : HOURS[s.frequency] ?? 24
    const due = !s.last_sent_at || now - new Date(s.last_sent_at).getTime() >= hours * 3600_000 - SLACK_MS
    if (!due) continue
    checked++
    await admin.from('reminder_settings').update({ last_sent_at: new Date(now).toISOString() }).eq('user_id', s.user_id)

    const { data: debts } = await admin.rpc('debts_summary_for', { p_user: s.user_id })
    if (!debts?.length) continue // nothing owed → no notification
    const { data: prof } = await admin.from('profiles').select('language').eq('id', s.user_id).single()
    const msg = reminderText(debts as Debt[], (prof?.language as Lang) ?? 'en')
    const r = await sendToUser(s.user_id, { ...msg, url: '/', tag: 'depo-reminder' })
    if (r.sent > 0) notified++
  }
  return json({ ok: true, due: checked, notified })
})
