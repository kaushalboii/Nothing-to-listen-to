const CACHE_NAME = 'ntlt-catalog-v1'

self.addEventListener('install', () => {
  self.skipWaiting()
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
  const isCatalogAsset =
    url.pathname.startsWith(`${scopePath}json/`) ||
    url.pathname.startsWith(`${scopePath}media/`)

  if (!isCatalogAsset) return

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
