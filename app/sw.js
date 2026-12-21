// Einfacher Service Worker: App-Dateien offline verfügbar, Daten immer live. Dazu Push-Benachrichtigungen.
const CACHE = 'aldenios-v19';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/i18n.js', 'js/food.js', 'js/shop.js', 'js/words.js', 'js/marks.js', 'js/config.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Netzwerk zuerst und am Browser-Cache vorbei (Pages cacht 10 Min.), damit Updates sofort ankommen; offline aus dem Cache.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});

// Neuer Familientermin: Benachrichtigung anzeigen und Punkt/Zahl am App-Symbol setzen
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() }; }
  const badge = self.navigator.setAppBadge ? self.navigator.setAppBadge(d.count || 1).catch(() => {}) : null;
  e.waitUntil(Promise.all([badge, self.registration.showNotification(d.title || 'AldenIOs', {
    body: d.body || '', tag: d.tag || 'aldenios', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', data: { url: d.url || './' },
  })]));
});

// Antippen öffnet die App (oder holt das offene Fenster nach vorn)
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => new URL(x.url).pathname.startsWith(new URL(self.registration.scope).pathname));
    return c ? c.focus() : self.clients.openWindow(self.registration.scope);
  }));
});
