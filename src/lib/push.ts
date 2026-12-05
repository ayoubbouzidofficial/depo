import { supabase } from './supabase'

export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

export type PushSupport = 'ok' | 'unsupported' | 'ios-needs-install' | 'no-key'

const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

/** Can this browser receive push notifications right now? */
export function pushSupport(): PushSupport {
  const hasApis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  // iPhone/iPad only allow web push for apps added to the Home Screen (iOS 16.4+)
  if (isIOS() && !isInstalled()) return 'ios-needs-install'
  if (!hasApis) return 'unsupported'
  if (!VAPID_PUBLIC_KEY) return 'no-key'
  return 'ok'
}

/** The VAPID key is base64url text; the browser wants raw bytes. */
function keyToBytes(base64: string) {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/** Waits for the service worker (it isn't there in `npm run dev`, only in a build). */
async function serviceWorker() {
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('no-sw')), 8000))
  return Promise.race([navigator.serviceWorker.ready, timeout])
}

/** This device's current push subscription, if any. */
export async function currentSubscription() {
  if (!('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** Was this subscription made with the app's current public key? (An old key = every push is refused.) */
function sameKey(sub: PushSubscription) {
  const k = sub.options?.applicationServerKey
  if (!k || !VAPID_PUBLIC_KEY) return true // browser doesn't tell us: assume yes
  const a = new Uint8Array(k)
  const b = keyToBytes(VAPID_PUBLIC_KEY)
  return a.length === b.length && a.every((v, i) => v === b[i])
}

async function saveOnServer(sub: PushSubscription) {
  const j = sub.toJSON()
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: sub.endpoint,
    p_p256dh: j.keys?.p256dh ?? '',
    p_auth: j.keys?.auth ?? '',
    p_user_agent: navigator.userAgent,
  })
  if (error) throw error
}

/** Subscribes (or re-subscribes if the key changed) and saves the subscription on the server. */
async function subscribeAndSave(reg: ServiceWorkerRegistration) {
  let sub = await reg.pushManager.getSubscription()
  if (sub && !sameKey(sub)) {
    await sub.unsubscribe()
    sub = null
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(VAPID_PUBLIC_KEY!) })
  await saveOnServer(sub)
  return sub
}

/** Asks permission, subscribes this device and saves it on the server. Throws 'denied' / 'no-sw'. */
export async function enablePushOnThisDevice() {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('denied')
  await subscribeAndSave(await serviceWorker())
}

/**
 * At app start (silent, no prompt): if notifications are allowed, make sure this device's subscription
 * is current and saved on the server (it may have been removed, made with an old key, or saved for another account).
 */
export async function syncPushSubscription() {
  try {
    if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return
    const reg = await navigator.serviceWorker.getRegistration()
    if (!reg || !(await reg.pushManager.getSubscription())) return // never enabled here: don't subscribe silently
    await subscribeAndSave(reg)
  } catch {
    /* best effort */
  }
}

/** Stops notifications on this device (and forgets it on the server). */
export async function disablePushOnThisDevice() {
  const sub = await currentSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

export interface DeviceDiagnostics {
  support: PushSupport
  permission: NotificationPermission | 'unsupported'
  serviceWorker: 'active' | 'installing' | 'none' | 'unsupported'
  subscribed: boolean
  keyMatches: boolean | null
  savedOnServer: boolean
  lastSuccessAt: string | null
  lastError: string | null
}

/** Everything we can check from this device. */
export async function deviceDiagnostics(): Promise<DeviceDiagnostics> {
  const permission = 'Notification' in window ? Notification.permission : 'unsupported'
  let sw: DeviceDiagnostics['serviceWorker'] = 'unsupported'
  let sub: PushSubscription | null = null
  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.getRegistration()
    sw = reg?.active ? 'active' : reg?.installing || reg?.waiting ? 'installing' : 'none'
    sub = (await reg?.pushManager?.getSubscription()) ?? null
  }
  let row: { last_success_at: string | null; last_error: string | null } | null = null
  if (sub) {
    const { data } = await supabase.from('push_subscriptions').select('last_success_at, last_error').eq('endpoint', sub.endpoint).maybeSingle()
    row = data
  }
  return {
    support: pushSupport(),
    permission,
    serviceWorker: sw,
    subscribed: !!sub,
    keyMatches: sub ? sameKey(sub) : null,
    savedOnServer: !!row,
    lastSuccessAt: row?.last_success_at ?? null,
    lastError: row?.last_error ?? null,
  }
}
