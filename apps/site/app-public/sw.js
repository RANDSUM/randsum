// Offline for the RANDSUM Roller at app.randsum.dev. The host serves only the
// app, so the worker is scoped to the whole origin. The page is network-first (a deploy shows up on the next
// online visit) and falls back to the cached copy; fingerprinted /_astro/
// assets and the app's own files are cache-first.
//
// scripts/build-app.ts names the cache after each build (replacing the
// development name below), so every deploy ships a new worker: it installs into
// a cache of its own. Activating it keeps the build before it, whose tabs may
// still be open and lazy-load its /_astro/ files (caches.match reads every
// cache), and deletes the builds older than that, so they do not pile up.
const CACHE = 'randsum-app-dev'
const SHELL = [
  '/',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png'
]

// Module scripts and fonts are CORS requests, so the server may answer with a
// Vary header the cached copy doesn't satisfy; the fingerprint is the identity.
const MATCH = { ignoreVary: true, ignoreSearch: true }

// This build's copy first; then any cache, where the build before this one
// still holds the /_astro/ files its open tabs load
const cached = async request =>
  (await (await caches.open(CACHE)).match(request, MATCH)) ?? caches.match(request, MATCH)

// Every /_astro/ file the page names: scripts, styles, fonts
const assetsIn = html => [...new Set(html.match(/\/_astro\/[^"'()\s]+/g) ?? [])]

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      await cache.addAll(SHELL)
      const page = await cache.match('/', MATCH)
      if (page) await cache.addAll(assetsIn(await page.text())).catch(() => undefined)
      await self.skipWaiting()
    })()
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      // caches.keys() lists caches in the order they were made: the last
      // earlier build is the one before this
      const earlier = (await caches.keys()).filter(
        key => key.startsWith('randsum-app-') && key !== CACHE
      )
      await Promise.all(earlier.slice(0, -1).map(key => caches.delete(key)))
      await self.clients.claim()
    })()
  )
})

// The page sends what it loaded before this worker took control
self.addEventListener('message', event => {
  if (event.data?.type !== 'cache' || !Array.isArray(event.data.urls)) return
  const urls = event.data.urls.filter(
    url => new URL(url, self.location.origin).origin === self.location.origin
  )
  event.waitUntil(
    caches
      .open(CACHE)
      .then(cache =>
        Promise.all(
          urls.map(url =>
            cache.match(url, MATCH).then(hit => hit ?? cache.add(url).catch(() => undefined))
          )
        )
      )
  )
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request)
          if (response.ok) {
            const cache = await caches.open(CACHE)
            await cache.put('/', response.clone())
          }
          return response
        } catch {
          return (await cached('/')) ?? Response.error()
        }
      })()
    )
    return
  }

  if (url.pathname.startsWith('/_astro/') || SHELL.includes(url.pathname)) {
    event.respondWith(
      (async () => {
        const hit = await cached(request)
        if (hit) return hit
        const response = await fetch(request)
        if (response.ok) {
          const cache = await caches.open(CACHE)
          await cache.put(request, response.clone())
        }
        return response
      })()
    )
  }
})
