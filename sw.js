const CACHE_NAME = 'ntlt-app-v3'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || request.headers.has('range')) return

  let url
  try {
    url = new URL(request.url)
  } catch {
    return
  }

  if (url.origin !== self.location.origin) return

  const scopePath = new URL(self.registration.scope).pathname
  if (!url.pathname.startsWith(scopePath)) return

  const relPath = url.pathname.slice(scopePath.length)
  const isNavigation =
    request.mode === 'navigate' ||
    relPath === '' ||
    relPath === 'index.html' ||
    relPath === '404.html'

  if (isNavigation) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const response = await fetch(request)
          if (response && response.status === 200 && response.type === 'basic') {
            cache.put(request, response.clone()).catch(() => {})
          }
          return response
        } catch {
          const cached =
            (await cache.match(request)) ||
            (await cache.match(scopePath)) ||
            (await cache.match(`${scopePath}index.html`))
          if (cached) return cached
          return new Response('Offline — please reconnect to load the app.', {
            status: 503,
            statusText: 'Offline',
          })
        }
      }),
    )
    return
  }

  const isCacheableAsset =
    relPath.startsWith('json/') ||
    relPath.startsWith('media/') ||
    relPath.startsWith('assets/') ||
    relPath === 'manifest.webmanifest' ||
    relPath.startsWith('favicon') ||
    relPath === 'apple-touch-icon.png'

  if (!isCacheableAsset) return

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request)
      const networkUpdate = fetch(request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          cache.put(request, response.clone()).catch(() => {})
        }
        return response
      })

      if (cached) {
        event.waitUntil(networkUpdate.catch(() => {}))
        return cached
      }

      return networkUpdate
    }),
  )
})
