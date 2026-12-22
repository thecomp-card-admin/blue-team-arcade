// Blue Team Arcade service worker (from Comp Kit). Bump VERSION on every deploy.
// Navigations: network first, cache fallback. Other same-origin GETs: cache first, refreshed in background.
const VERSION = 'bta-v0.7.0';
const ASSETS = [
  './', './index.html', './config.js', './echo/', './echo/index.html', './manifest.webmanifest',
  './kit/kit.css', './theme.css', './kit/store.js', './kit/fmt.js', './kit/pwa.js', './kit/backup.js', './kit/swipe.js', './kit/look.js', './kit/account.js', './kit/sync.js', './kit/account-ui.js',
  './app/app.css', './app/main.js', './app/engine.js', './app/avalanche.js', './app/review.js', './app/portdefense.js', './app/recall.js', './app/quiz.js', './app/explain.js', './app/patch.js',
  './packs/acronyms.json', './packs/objectives.json', './packs/ports.schema.json', './packs/ports.json', './packs/decoys.json', './packs/why.json', './packs/mcq.json',
  './demo/seed.json',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      const copy = res.clone();
      caches.open(VERSION).then(function (c) { c.put(req, copy); });
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || caches.match('./index.html'); });
    }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    const net = fetch(req).then(function (res) {
      if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});
