// Bump the version when changing a runtime file. New versions activate once
// existing tabs close; do not force mixed versions into an ongoing conversation.
const CACHE_PREFIX = `countertalk:${self.registration.scope}:`;
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const FILES = ['./', './index.html', './styles.css', './app.js', './core.js', './phrases.js', './icon.svg', './sw.js'];
const URLS = FILES.map(file => new URL(file, self.registration.scope).href);
const OWN_FILES = new Set(URLS);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(URLS)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  if (!OWN_FILES.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(url.href) || fetch(event.request);
  })());
});
