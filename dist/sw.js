/**
 * Offline shell for the installed simulation.
 *
 * Navigations are network-first so a redeploy is picked up on the next load;
 * hashed build assets are cache-first because their filenames change with every
 * build. That combination means "change it and re-download" is just: deploy,
 * reopen the app, done — while a headset with no network still boots.
 *
 * Every cached file is read in full before it is stored: a streamed cache.add()
 * or a live clone() gets cut short when the page reloads on controllerchange,
 * which used to leave truncated scripts in the cache.
 *
 * Bump CACHE when the shell file list changes.
 */

const CACHE = 'vr-medical-shell-v87';
const OFFLINE_URL = './index.html';
const SHELL = [
  './',
  './index.html',
  './desktop-look.js',
  './custom-models.js',
  './raytrace.js',
  './artifact-highlight.js',
  './audio-room.js',
  './debrief-drop.js',
  './manifest.webmanifest',
  './icons/app-192.png',
  './icons/app-512.png',
];

/** Store one complete file in the cache (body read in full first). */
async function storeComplete(key, response) {
  const body = await response.blob();
  const cache = await caches.open(CACHE);
  await cache.put(key, new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers }));
}

/**
 * A promise resolved by hand. event.waitUntil() must be called while the event is
 * being dispatched, so a fetch listener hands one of these to waitUntil and
 * resolves it from the response chain with the copy to cache (or null).
 */
function handoff() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // A single missing shell file must not block installation.
      await Promise.allSettled(SHELL.map(async (url) => {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error(url + ' ' + res.status);
        await storeComplete(url, res);
      }));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // The page gets its response as soon as the network answers; the cache copy is
  // stored in the background under waitUntil, so a cache write never delays or
  // blocks a fetch.
  const copy = handoff();

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then((response) => {
        copy.resolve(response.ok ? response.clone() : null);
        return response;
      }).catch(async () => {
        copy.resolve(null);
        return (await caches.match(OFFLINE_URL)) ?? Response.error();
      }),
    );
    event.waitUntil(copy.promise.then((c) => (c ? storeComplete(OFFLINE_URL, c) : undefined)).catch(() => {}));
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        copy.resolve(null);
        return cached;
      }
      return fetch(request).then((response) => {
        copy.resolve(response.ok && response.type === 'basic' ? response.clone() : null);
        return response;
      });
    }).catch(() => {
      copy.resolve(null);
      return Response.error();
    }),
  );
  event.waitUntil(copy.promise.then((c) => (c ? storeComplete(request, c) : undefined)).catch(() => {}));
});
