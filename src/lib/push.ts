import { supabase } from './supabase'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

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

/** Asks permission, subscribes this device and saves it on the server. Throws 'denied' / 'no-sw'. */
export async function enablePushOnThisDevice() {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('denied')
  const reg = await serviceWorker()
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(VAPID_PUBLIC_KEY!) }))
  const j = sub.toJSON()
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: sub.endpoint,
    p_p256dh: j.keys?.p256dh ?? '',
    p_auth: j.keys?.auth ?? '',
    p_user_agent: navigator.userAgent,
  })
  if (error) throw error
}

/** Stops notifications on this device (and forgets it on the server). */
export async function disablePushOnThisDevice() {
  const sub = await currentSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}
