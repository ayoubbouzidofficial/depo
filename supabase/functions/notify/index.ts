// Depo · Edge Function "notify"
// Called by the DATABASE (pg_net, see notify_push() in the migrations) whenever something needs a push:
//   { event: 'expense_share',  id: <expense id> }    → people who must accept their share
//   { event: 'expense_delete', id: <expense id> }    → people who must approve a deletion
//   { event: 'settlement',     id: <settlement id> } → the person who must confirm a payment
//   { event: 'message',        id: <message id> }    → chat members who are not in the app right now
//
// Deploy with "Verify JWT" OFF. It only accepts calls carrying the header x-cron-secret = CRON_SECRET.
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET (same as send-reminders).

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

type Lang = 'en' | 'fr' | 'ar' | 'es' | 'it'
type Key = 'share' | 'shareNoNote' | 'del' | 'paid' | 'confirm' | 'notReceived' | 'accept' | 'decline' | 'approve' | 'refuse' | 'expense'
const TEXT: Record<Lang, Record<Key, string>> = {
  en: { share: '{name} added “{note}” — accept your share {amount}', shareNoNote: '{name} added an expense — accept your share {amount}', del: '{name} wants to delete “{note}” — approve?', paid: '{name} says they paid you {amount} — confirm?', confirm: 'Confirm', notReceived: 'Not received', accept: 'Accept', decline: 'Decline', approve: 'Approve', refuse: 'Refuse', expense: 'an expense' },
  fr: { share: '{name} a ajouté « {note} » — acceptez votre part de {amount}', shareNoNote: '{name} a ajouté une dépense — acceptez votre part de {amount}', del: '{name} veut supprimer « {note} » — approuver ?', paid: '{name} dit vous avoir payé {amount} — confirmer ?', confirm: 'Confirmer', notReceived: 'Pas reçu', accept: 'Accepter', decline: 'Refuser', approve: 'Approuver', refuse: 'Refuser', expense: 'une dépense' },
  ar: { share: 'أضاف {name} «{note}» — اقبل حصتك {amount}', shareNoNote: 'أضاف {name} مصروفًا — اقبل حصتك {amount}', del: 'يريد {name} حذف «{note}» — موافق؟', paid: 'يقول {name} إنه دفع لك {amount} — هل تؤكد؟', confirm: 'تأكيد', notReceived: 'لم أستلم', accept: 'قبول', decline: 'رفض', approve: 'موافقة', refuse: 'رفض', expense: 'مصروفًا' },
  es: { share: '{name} añadió «{note}» — acepta tu parte de {amount}', shareNoNote: '{name} añadió un gasto — acepta tu parte de {amount}', del: '{name} quiere eliminar «{note}» — ¿aprobar?', paid: '{name} dice que te pagó {amount} — ¿confirmar?', confirm: 'Confirmar', notReceived: 'No recibido', accept: 'Aceptar', decline: 'Rechazar', approve: 'Aprobar', refuse: 'Rechazar', expense: 'un gasto' },
  it: { share: '{name} ha aggiunto “{note}” — accetta la tua quota di {amount}', shareNoNote: '{name} ha aggiunto una spesa — accetta la tua quota di {amount}', del: '{name} vuole eliminare “{note}” — approvi?', paid: '{name} dice di averti pagato {amount} — confermi?', confirm: 'Conferma', notReceived: 'Non ricevuto', accept: 'Accetta', decline: 'Rifiuta', approve: 'Approva', refuse: 'Rifiuta', expense: 'una spesa' },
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

interface Payload {
  title: string
  body: string
  url: string
  tag: string
  actions?: { action: string; title: string; url: string }[]
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const cronSecret = Deno.env.get('CRON_SECRET')
  if (!cronSecret || req.headers.get('x-cron-secret') !== cronSecret) return json({ error: 'Not allowed' }, 401)

  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')
  const subject = Deno.env.get('VAPID_SUBJECT')
  if (!vapidPublic || !vapidPrivate || !subject) {
    console.error('notify: VAPID secrets are not set')
    return json({ error: 'VAPID secrets are not set' }, 500)
  }
  webpush.setVapidDetails(subject, vapidPublic, vapidPrivate)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  async function profile(id: string | null) {
    if (!id) return { name: 'Depo', lang: 'en' as Lang }
    const { data } = await admin.from('profiles').select('full_name, username, language').eq('id', id).single()
    return { name: data?.full_name?.trim().split(/\s+/)[0] || data?.username || 'Depo', lang: ((data?.language as Lang) ?? 'en') }
  }

  async function sendToUser(userId: string, build: (lang: Lang) => Payload) {
    const [{ data: subs }, { lang }] = await Promise.all([
      admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId),
      profile(userId),
    ])
    const payload = JSON.stringify(build(TEXT[lang] ? lang : 'en'))
    let sent = 0
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 24 * 3600, urgency: 'high' })
        sent++
        await admin.from('push_subscriptions').update({ last_success_at: new Date().toISOString(), last_error: null }).eq('id', s.id)
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        const message = String((e as { body?: string }).body || (e as Error).message || 'error').slice(0, 300)
        if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id)
        else {
          console.error('notify: push failed', code, message)
          await admin.from('push_subscriptions').update({ last_error: `${code ?? ''} ${message}`.trim() }).eq('id', s.id)
        }
      }
    }
    return sent
  }

  const { event, id } = await req.json().catch(() => ({}))
  if (!event || !id) return json({ error: 'Missing event or id' }, 400)
  let sent = 0

  if (event === 'expense_share' || event === 'expense_delete') {
    const { data: e } = await admin
      .from('expenses')
      .select('id, note, currency, created_by, delete_requested_by, expense_splits(user_id, share, status)')
      .eq('id', id)
      .single()
    if (!e) return json({ ok: true, skipped: 'gone' })
    const url = `/expenses/${e.id}`
    if (event === 'expense_share') {
      const from = await profile(e.created_by)
      for (const s of e.expense_splits.filter((s: { status: string }) => s.status === 'pending')) {
        sent += await sendToUser(s.user_id, (lang) => {
          const T = TEXT[lang]
          const amount = money(Number(s.share), e.currency, lang)
          return {
            title: 'Depo',
            body: e.note ? fill(T.share, { name: from.name, note: e.note, amount }) : fill(T.shareNoNote, { name: from.name, amount }),
            url,
            tag: `share-${e.id}`,
            actions: [
              { action: 'accept', title: T.accept, url: `${url}?do=accept` },
              { action: 'decline', title: T.decline, url: `${url}?do=decline` },
            ],
          }
        })
      }
    } else {
      const from = await profile(e.delete_requested_by)
      const { data: approvers } = await admin.rpc('expense_delete_approvers', { p_expense: e.id, p_requester: e.delete_requested_by })
      for (const uid of (approvers ?? []) as string[]) {
        sent += await sendToUser(uid, (lang) => {
          const T = TEXT[lang]
          return {
            title: 'Depo',
            body: fill(T.del, { name: from.name, note: e.note || T.expense }),
            url,
            tag: `delete-${e.id}`,
            actions: [
              { action: 'approve', title: T.approve, url: `${url}?do=approve` },
              { action: 'refuse', title: T.refuse, url: `${url}?do=refuse` },
            ],
          }
        })
      }
    }
  } else if (event === 'settlement') {
    const { data: st } = await admin.from('settlements').select('id, from_user, to_user, created_by, amount, currency, status').eq('id', id).single()
    if (!st || st.status !== 'pending') return json({ ok: true, skipped: 'not pending' })
    // The person who did NOT record it confirms it
    const confirmer = st.created_by === st.from_user ? st.to_user : st.from_user
    const from = await profile(st.created_by)
    const url = `/payments/${st.id}`
    sent += await sendToUser(confirmer, (lang) => {
      const T = TEXT[lang]
      return {
        title: 'Depo',
        body: fill(T.paid, { name: from.name, amount: money(Number(st.amount), st.currency, lang) }),
        url,
        tag: `settlement-${st.id}`,
        actions: [
          { action: 'confirm', title: T.confirm, url: `${url}?do=confirm` },
          { action: 'reject', title: T.notReceived, url: `${url}?do=reject` },
        ],
      }
    })
  } else if (event === 'message') {
    const { data: m } = await admin.from('messages').select('id, body, sender_id, conversation_id, deleted_at').eq('id', id).single()
    if (!m || m.deleted_at) return json({ ok: true, skipped: 'gone' })
    const [{ data: conv }, { data: members }, sender] = await Promise.all([
      admin.from('conversations').select('type, group:groups(name)').eq('id', m.conversation_id).single(),
      admin.from('conversation_participants').select('user_id').eq('conversation_id', m.conversation_id).neq('user_id', m.sender_id),
      profile(m.sender_id),
    ])
    const ids = (members ?? []).map((r: { user_id: string }) => r.user_id)
    // Skip people who have Depo open right now (the app tells the server while it's visible)
    const { data: present } = await admin
      .from('user_presence')
      .select('user_id')
      .in('user_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
      .gte('seen_at', new Date(Date.now() - 70_000).toISOString())
    const active = new Set((present ?? []).map((p: { user_id: string }) => p.user_id))
    const groupName = (conv?.group as { name?: string } | null)?.name
    const body = m.body.length > 140 ? `${m.body.slice(0, 139)}…` : m.body
    for (const uid of ids.filter((u: string) => !active.has(u))) {
      sent += await sendToUser(uid, () => ({
        title: groupName ? `${sender.name} · ${groupName}` : sender.name,
        body,
        url: `/chat/${m.conversation_id}`,
        tag: `chat-${m.conversation_id}`,
      }))
    }
  } else {
    return json({ error: 'Unknown event' }, 400)
  }

  console.log('notify', event, id, 'sent', sent)
  return json({ ok: true, sent })
})
