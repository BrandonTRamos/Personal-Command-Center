// Push notification handlers, loaded into the generated service worker (see vite.config.ts).
// Payloads come from amplify/functions/notify: { title, body, url, tag }.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Command Center', {
      body: data.body || '',
      icon: '/pwa-192.png',
      badge: '/pwa-192.png',
      tag: data.tag,
      data: { url: data.url || '/' },
    }),
  )
})

// Tapping a notification focuses the open app, or opens it. An open app is told the URL (e.g. `/?briefing=<id>`)
// so it can show that briefing without reloading (src/lib/openFromNotification.ts).
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if (!('focus' in w)) continue
        w.postMessage({ type: 'open', url })
        return w.focus()
      }
      return self.clients.openWindow(url)
    }),
  )
})
