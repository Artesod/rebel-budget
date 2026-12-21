/* Rebel Budget service worker.
 *
 * Saves the app's own files (HTML, JS, CSS, fonts, icons) so the installed app
 * opens without a signal. It never stores API responses: expense data always
 * comes fresh from the backend, and requests to /api/ go straight to the network.
 *
 * Only registered in production builds (see src/serviceWorkerRegistration.ts).
 */

const CACHE = 'rebel-budget-app-v1';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Every file in the build, as listed by Create React App.
      const manifest = await fetch('/asset-manifest.json', { cache: 'no-store' }).then((r) => r.json());
      const buildFiles = Object.values(manifest.files || {}).filter((url) => !url.endsWith('.map'));
      await cache.addAll(['/', '/index.html', '/manifest.json', ...buildFiles]);
      // Icons are optional: a missing one must not stop the install.
      const icons = ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];
      await Promise.all(icons.map((url) => cache.add(url).catch(() => undefined)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Fonts: use the saved copy, refresh it in the background.
  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // Anything else from another site, and all API calls, go straight to the network.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Pages: try the network first so updates show up. If it fails, or has not
  // answered within a few seconds (the free host sleeps when idle and can take
  // a minute to wake), open the saved app instead and let the network request
  // finish in the background to refresh the saved copy for next time.
  if (request.mode === 'navigate') {
    const network = fetch(request).then((response) => {
      // Every route serves the same app page, so keep the newest good copy.
      if (response.ok) {
        const copy = response.clone();
        return caches
          .open(CACHE)
          .then((cache) => cache.put('/index.html', copy))
          .then(() => response);
      }
      return response;
    });
    event.waitUntil(network.catch(() => undefined));
    event.respondWith(navigationResponse(network));
    return;
  }

  // Build files have a hash in their name, so a saved copy is always correct.
  event.respondWith(cacheFirst(request));
});

/** How long a page load waits for the network before the saved app is used. */
const NAVIGATION_TIMEOUT_MS = 3000;

async function navigationResponse(network) {
  const cached = await caches.match('/index.html');
  // Nothing saved yet (first visit): the network is the only option.
  if (!cached) return network;

  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NAVIGATION_TIMEOUT_MS));
  try {
    const response = await Promise.race([network, timeout]);
    // A server error (e.g. 502 while the host starts) is no better than the saved app.
    return response && response.status < 500 ? response : cached;
  } catch {
    return cached;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const fresh = fetch(request)
    .then((response) => {
      if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || fresh;
}
