const CACHE_PREFIX = `tabata:${self.registration.scope}:`;
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const assetUrl = (path) => new URL(path, self.registration.scope).href;
const home = assetUrl('./');
const index = assetUrl('./index.html');
const assets = new Set([
  './index.html', './style.css', './app.js', './timer.js', './audio.js', './storage.js',
  './wake-lock.js', './manifest.json', './icons/icon-192.png', './icons/icon-512.png',
].map(assetUrl));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) =>
    cache.addAll([...assets].map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names
    .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
    .map((name) => caches.delete(name)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  url.search = '';
  const key = request.mode === 'navigate' && url.href === home ? index : url.href;
  if (!assets.has(key)) return;

  event.respondWith(caches.open(CACHE_NAME).then(async (cache) =>
    (await cache.match(key)) ?? fetch(request)));
});
