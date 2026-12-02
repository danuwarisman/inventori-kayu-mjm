const buildVersion = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE_NAME = `mjm-static-${buildVersion}`;
const STATIC_FILE = /\.(?:css|js|mjs|woff2?|ttf|otf|png|jpe?g|svg|ico|webp|avif)$/i;

self.addEventListener('install', () => {});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('mjm-static-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const isStaticAsset =
    url.origin === self.location.origin &&
    request.method === 'GET' &&
    (url.pathname.startsWith('/_next/static/') ||
      (!url.pathname.startsWith('/api-proxy/') &&
        !url.pathname.startsWith('/api/') &&
        STATIC_FILE.test(url.pathname)));

  if (!isStaticAsset) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;

      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        await cache.put(request, response.clone());
      }
      return response;
    })
  );
});
