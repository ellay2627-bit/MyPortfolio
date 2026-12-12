const CACHE_NAME = 'ellay-media-cache-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('ellay-media-cache-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isCacheableImageRequest(request, url) {
  if (request.method !== 'GET') return false;
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/__local-cms')) return false;

  const isMediaPath =
    url.pathname.startsWith('/images/') ||
    url.pathname.startsWith('/uploads/') ||
    url.pathname.startsWith('/assets/');

  const isImageExt = /\.(webp|png|jpe?g|gif|avif|svg)$/i.test(url.pathname);
  return request.destination === 'image' || (isMediaPath && isImageExt);
}

const inFlightRequests = new Map();

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (!isCacheableImageRequest(request, url)) return;

  const cacheKey = url.href;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) {
        return cached;
      }

      let pending = inFlightRequests.get(cacheKey);
      if (!pending) {
        pending = fetch(request)
          .then(async (response) => {
            if (response && response.ok && response.type === 'basic') {
              await cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .finally(() => {
            inFlightRequests.delete(cacheKey);
          });
        inFlightRequests.set(cacheKey, pending);
      }

      const sharedResponse = await pending;
      return sharedResponse.clone();
    })
  );
});
