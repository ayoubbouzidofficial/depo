/* Depo push notifications — loaded into the service worker (see vite.config.ts, workbox.importScripts). */

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const actions = Array.isArray(data.actions) ? data.actions.slice(0, 2) : []
  event.waitUntil(
    self.registration.showNotification(data.title || 'Depo', {
      body: data.body || '',
      icon: '/icons/pwa-192x192.png',
      badge: '/icons/pwa-64x64.png',
      tag: data.tag || 'depo',
      renotify: true,
      // Buttons (Android/desktop). Each opens Depo on the matching screen.
      actions: actions.map((a) => ({ action: a.action, title: a.title })),
      data: { url: data.url || '/', actions: Object.fromEntries(actions.map((a) => [a.action, a.url])) },
    }),
  )
})

// Tapping the notification (or one of its buttons) opens Depo on the right screen
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const d = event.notification.data || {}
  const url = (event.action && d.actions && d.actions[event.action]) || d.url || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
      for (const client of list) {
        if ('focus' in client) {
          await client.focus()
          if ('navigate' in client) {
            try {
              return await client.navigate(url)
            } catch {
              /* uncontrolled client: fall through to postMessage */
            }
          }
          client.postMessage({ type: 'depo-open', url })
          return
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
