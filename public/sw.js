// Pitchly Progressive Web App Service Worker
// Production App Shell Caching & Offline Resilience

const CACHE_VERSION = 'v6';
const CACHE_NAME = `pitchly-app-shell-${CACHE_VERSION}`;

const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon-32x32.png',
  '/favicon-16x16.png',
  '/icon-192.png',
  '/icon-512.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-192x192.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/favicon-light-32x32.png',
  '/favicon-light-16x16.png',
  '/icon-light-192.png',
  '/icon-light-512.png',
  '/pwa-light-192x192.png',
  '/pwa-light-512x512.png',
  '/pwa-maskable-light-192x192.png',
  '/pwa-maskable-light-512x512.png',
  '/apple-touch-icon-light.png',
];

// Install: precache static app shell assets and activate immediately
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log(`[SW] Precaching app shell assets (${CACHE_NAME})`);
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('[SW] Non-fatal precache item fetch issue:', err);
      });
    })
  );
});

// Activate: clean up all outdated cache buckets and claim clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[SW] Removing outdated cache bucket:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch event handler
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // 1. Never intercept non-GET requests
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 2. Never cache Firebase, Firestore, Cloudinary, or API requests
  if (
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('identitytoolkit') ||
    url.hostname.includes('securetoken') ||
    url.hostname.includes('cloudinary.com') ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // 3. Never intercept or cache Vite dev server requests, node_modules, or ais-dev hostnames
  if (
    url.hostname.includes('ais-dev') ||
    url.pathname.includes('/node_modules/') ||
    url.pathname.includes('/@vite') ||
    url.pathname.includes('/@fs') ||
    url.pathname.includes('/@id') ||
    url.search.includes('v=') ||
    url.search.includes('t=')
  ) {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isHashedAsset = isSameOrigin && url.pathname.startsWith('/assets/');
  const isStaticAppIcon =
    isSameOrigin &&
    (url.pathname.endsWith('.png') ||
      url.pathname.endsWith('.svg') ||
      url.pathname.endsWith('.ico') ||
      url.pathname === '/manifest.json');

  // 4. Cache-first ONLY for same-origin immutable hashed assets under /assets/ and static app icons/manifest
  if (isHashedAsset || isStaticAppIcon) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  const isNavigation = request.mode === 'navigate';
  const isScript = request.destination === 'script' || url.pathname.endsWith('.js');

  // 5. Network-first for navigation requests (HTML) and script requests (fall back to cache only when offline)
  if (isNavigation || isScript) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(request).then((cached) => {
            if (cached) return cached;
            if (isNavigation) {
              return caches.match('/index.html') || caches.match('/');
            }
            return Promise.reject(new Error('Network unavailable and asset not cached'));
          });
        })
    );
    return;
  }
});

// Safe relative path guard for notification click targets
function sanitizeTargetUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '/';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin === self.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // Fall back to root
  }
  return '/';
}

// Handle incoming Web Push events
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Pitchly Update',
    body: 'You have a new match or booking update.',
    url: '/#/bookings',
    tag: 'pitchly-alert',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: String(parsed.title || payload.title).slice(0, 120),
        body: String(parsed.body || payload.body).slice(0, 300),
        url: sanitizeTargetUrl(parsed.url || payload.url),
        tag: String(parsed.tag || payload.tag).slice(0, 64),
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text.slice(0, 300);
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-192.png',
      badge: '/favicon-32x32.png',
      tag: payload.tag,
      renotify: true,
      data: { url: payload.url },
    })
  );
});

// Handle client-initiated OS notification messages
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'SHOW_NOTIFICATION' || !data.payload) return;
  const { title, body, url, tag } = data.payload;
  event.waitUntil(
    self.registration.showNotification(String(title || 'Pitchly').slice(0, 120), {
      body: String(body || '').slice(0, 300),
      icon: '/icon-192.png',
      badge: '/favicon-32x32.png',
      tag: String(tag || 'pitchly-local').slice(0, 64),
      renotify: true,
      data: { url: sanitizeTargetUrl(url || '/#/bookings') },
    })
  );
});

// Focus or open the Pitchly app when a notification is clicked
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeTargetUrl(event.notification?.data?.url || '/#/bookings');

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl !== '/') {
            return client.navigate(targetUrl).catch(() => client);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
