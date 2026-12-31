/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core'
import {
  cleanupOutdatedCaches,
  matchPrecache,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { NetworkFirst } from 'workbox-strategies'
import { CacheableResponsePlugin } from 'workbox-cacheable-response'
import { ExpirationPlugin } from 'workbox-expiration'

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null } | string>
}

const LEGACY_CACHES = ['oraza-v4', 'oraza-static-v4', 'oraza-api-v4']
const PUBLIC_SUPABASE_TABLES_RE =
  /\/rest\/v1\/(prayer_times|ethno_events|rituals|ritual_steps|app_settings)(\?|$)/
const SAFE_INTERNAL_PATH_RE = /^\/[a-zA-Z0-9/_?=&%-]*$/

self.skipWaiting()
clientsClaim()

self.addEventListener('message', (event: ExtendableMessageEvent) => {
  if (event.data && (event.data as { type?: string }).type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('activate', (event: ExtendableEvent) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => LEGACY_CACHES.includes(name))
          .map((name) => caches.delete(name))
      )
    )
  )
})

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

const htmlNavigationStrategy = new NetworkFirst({
  cacheName: 'oraza-html-v1',
  networkTimeoutSeconds: 4,
  plugins: [
    new CacheableResponsePlugin({ statuses: [200] }),
    new ExpirationPlugin({
      maxEntries: 30,
      maxAgeSeconds: 7 * 24 * 60 * 60,
    }),
  ],
})

registerRoute(
  new NavigationRoute(
    async (options) => {
      try {
        const response = await htmlNavigationStrategy.handle(options)
        if (response) return response
      } catch {
        // Offline or network error — fall back to precached app shell
      }
      const fallback = await matchPrecache('/index.html')
      return fallback ?? Response.error()
    },
    {
      denylist: [
        /^\/api\//,
        /^\/auth\//,
        /^\/admin(\/|$)/,
        /^\/assets\//,
        /^\/\.well-known\//,
        /\/[^/?]+\.[^/]+$/,
      ],
    }
  )
)

// Cache ONLY public, non-PII Supabase read tables for offline resilience.
// Auth, profiles, notifications, telegram_users, push_subscriptions, and reports are never cached.
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    url.hostname.endsWith('.supabase.co') &&
    PUBLIC_SUPABASE_TABLES_RE.test(url.pathname),
  new NetworkFirst({
    cacheName: 'oraza-public-api-v1',
    networkTimeoutSeconds: 4,
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 60,
        maxAgeSeconds: 7 * 24 * 60 * 60,
      }),
    ],
  })
)

function sanitizeInternalPath(input: unknown): string {
  if (typeof input !== 'string') return '/'
  if (!input.startsWith('/') || input.startsWith('//')) return '/'
  return SAFE_INTERNAL_PATH_RE.test(input) ? input : '/'
}

self.addEventListener('push', (event: PushEvent) => {
  let title = 'ORAZA'
  let body = 'Новое уведомление'
  let url = '/'

  if (event.data) {
    try {
      const parsed = event.data.json() as {
        title?: unknown
        body?: unknown
        url?: unknown
      }
      if (typeof parsed.title === 'string' && parsed.title.trim()) {
        title = parsed.title.trim().slice(0, 150)
      }
      if (typeof parsed.body === 'string' && parsed.body.trim()) {
        body = parsed.body.trim().slice(0, 500)
      }
      url = sanitizeInternalPath(parsed.url)
    } catch {
      const fallbackText = event.data.text()
      if (fallbackText) {
        body = fallbackText.slice(0, 500)
      }
    }
  }

  const options: NotificationOptions = {
    body,
    icon: '/icon-192x192.png',
    badge: '/icon-72x72.png',
    data: { url },
  }

  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close()

  const rawData = event.notification.data as { url?: unknown } | string | undefined
  const rawPath = typeof rawData === 'string' ? rawData : rawData?.url
  const safePath = sanitizeInternalPath(rawPath)
  const targetUrl = new URL(safePath, self.location.origin).href

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin)) {
            return client.focus().then((focused) => {
              const target = focused ?? client
              if (target.url !== targetUrl && 'navigate' in target) {
                return target.navigate(targetUrl)
              }
              return target
            })
          }
        }
        return self.clients.openWindow(targetUrl)
      })
  )
})
