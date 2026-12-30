/* SurfCast SoCal Service Worker (v13) — Network-First with Offline Beach Fallback */
const CACHE_NAME = 'surfcast-socal-v13';
const APP_SHELL_URLS = [
  './',
  './index.html',
  './manifest.json',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
];

const BYPASS_HOSTS = [
  'api.open-meteo.com',
  'marine-api.open-meteo.com',
  'geocoding-api.open-meteo.com',
  'api.tidesandcurrents.noaa.gov',
];

const CACHEABLE_CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Always let live forecast & tide APIs go straight to network (app handles localStorage cache)
  if (BYPASS_HOSTS.includes(url.hostname)) {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isNavigation = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');

  // Network-first, cache-fallback for index.html / navigation so GitHub Pages updates apply immediately when online
  if (isSameOrigin && isNavigation) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put('./index.html', copy);
            }).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then(cached => cached || caches.match(req)))
    );
    return;
  }

  // Network-first with cache fallback for same-origin static files & Tailwind/Fonts CDN assets
  if (isSameOrigin || CACHEABLE_CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
