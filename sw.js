/* UniSpend Pro — Lightweight Network-First Service Worker (GitHub Pages Safe) */
const CACHE_NAME = 'unispend-pro-v26';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './pwa-maskable-512x512.png',
  './apple-touch-icon.png'
];

function offlineFallbackResponse() {
  return new Response('', { status: 503, statusText: 'Offline' });
}

function isCacheableSameOriginResponse(res) {
  return Boolean(res && res.ok && (res.type === 'basic' || res.type === 'default'));
}

function putInCache(key, response) {
  return caches.open(CACHE_NAME)
    .then((cache) => cache.put(key, response))
    .catch(() => undefined);
}

/**
 * Registers a deferred cache-write handle synchronously with event.waitUntil()
 * so background cache.put() work is never aborted when the worker goes idle.
 */
function createCacheWriteTracker(event) {
  let done;
  event.waitUntil(new Promise((resolve) => {
    done = resolve;
  }));
  return {
    save(key, response) {
      putInCache(key, response).finally(done);
    },
    finish() {
      done();
    }
  };
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // Cache each URL independently so one transient icon failure never aborts offline app-shell caching
      .then((cache) => Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never intercept GitHub API or other cross-origin dynamic sync calls
  if (url.origin !== self.location.origin) {
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
      const tracker = createCacheWriteTracker(event);
      event.respondWith(
        caches.match(req).then((cached) => {
          if (cached) {
            tracker.finish();
            return cached;
          }
          return fetch(req)
            .then((res) => {
              if (res && res.ok) tracker.save(req, res.clone());
              else tracker.finish();
              return res;
            })
            .catch(() => {
              tracker.finish();
              return offlineFallbackResponse();
            });
        })
      );
    }
    return;
  }

  // Network-first for HTML navigations so GitHub Pages updates appear immediately online
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    const tracker = createCacheWriteTracker(event);
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (isCacheableSameOriginResponse(res)) tracker.save('./index.html', res.clone());
          else tracker.finish();
          return res;
        })
        .catch(() => {
          tracker.finish();
          return caches.match(req)
            .then((m) => m || caches.match('./index.html'))
            .then((m) => m || new Response('Offline — please reconnect to load UniSpend Pro.', {
              status: 503,
              statusText: 'Offline',
              headers: { 'Content-Type': 'text/plain; charset=utf-8' }
            }));
        })
    );
    return;
  }

  // Stale-while-revalidate for local static PWA assets
  const tracker = createCacheWriteTracker(event);
  const networkFetch = fetch(req)
    .then((res) => {
      if (isCacheableSameOriginResponse(res)) tracker.save(req, res.clone());
      else tracker.finish();
      return res;
    })
    .catch(() => {
      tracker.finish();
      return null;
    });

  event.waitUntil(networkFetch);
  event.respondWith(
    caches.match(req).then((cached) => cached || networkFetch.then((res) => res || offlineFallbackResponse()))
  );
});
