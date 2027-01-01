/* 사장님달력 — lightweight PWA shell service worker.
   Runs only on HTTPS or localhost. index.html itself works on file:// without this file. */
var CACHE = 'radar-shell-v24';
var SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // add one by one so a single missing file cannot fail the whole install
      return Promise.all(SHELL.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  // Let cross-origin requests (Google Fonts etc.) go straight to the network.
  if (url.origin !== self.location.origin) return;
  // SEO files (robots.txt, sitemap.xml) are always network-only, never cached.
  if (/\/(robots\.txt|sitemap\.xml)$/.test(url.pathname)) return;

  // Navigations: network first, fall back to the cached shell when offline.
  // 하위 페이지(vat/ 등)는 앱 첫 화면 캐시를 덮어쓰지 않도록 각자 주소로 저장한다.
  if (req.mode === 'navigate') {
    var isHome = /\/sbiz-radar\/(index\.html)?$/.test(url.pathname);
    var key = isHome ? './index.html' : url.origin + url.pathname;
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        if (res.ok) caches.open(CACHE).then(function (cache) { cache.put(key, copy); });
        return res;
      }).catch(function () {
        return caches.match(key).then(function (hit) {
          return hit || caches.match('./index.html');
        });
      })
    );
    return;
  }

  // Same-origin assets: cache first, then network (and fill the cache).
  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});
