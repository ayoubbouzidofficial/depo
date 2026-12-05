import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from './supabase'
import { syncPushSubscription } from './push'

/**
 * While Depo is on screen, tell the server every 30 s (so chat pushes are skipped: you see messages live).
 * Also follows "open this screen" requests from the service worker (notification taps).
 */
export function usePresenceAndDeepLinks(uid: string | undefined) {
  const navigate = useNavigate()

  // Keep this device's push subscription valid and saved for the logged-in account
  useEffect(() => {
    if (uid) syncPushSubscription()
  }, [uid])

  useEffect(() => {
    if (!uid) return
    const ping = (active: boolean) => {
      supabase.rpc('touch_presence', { p_active: active }).then(
        () => undefined,
        () => undefined,
      )
    }
    let timer: number | undefined
    const update = () => {
      window.clearInterval(timer)
      if (document.visibilityState === 'visible') {
        ping(true)
        timer = window.setInterval(() => ping(true), 30_000)
      } else {
        ping(false)
      }
    }
    update()
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pagehide', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('pagehide', update)
    }
  }, [uid])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'depo-open' && typeof e.data.url === 'string' && e.data.url.startsWith('/')) navigate(e.data.url)
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [navigate])
}
