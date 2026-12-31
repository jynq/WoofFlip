// Only shows notifications. Nothing is cached, so the app is always the current version.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  const { title = 'WoofFlip', body = '', photo = '' } = event.data?.json() ?? {}
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge.png',
      tag: 'remix',
      data: { photo },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { photo } = event.notification.data
  const url = new URL(photo ? `#/photo/${encodeURIComponent(photo)}` : '#/', self.registration.scope).href
  event.waitUntil(open(url))
})

async function open(url) {
  const [page] = await self.clients.matchAll({ type: 'window' })
  if (!page) return self.clients.openWindow(url)
  await page.navigate(url)
  return page.focus()
}
