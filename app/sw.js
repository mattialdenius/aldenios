// Service Worker: App-Dateien, Schrift und Rezeptbilder offline verfügbar. Den letzten Stand der Daten speichert die App selbst (js/store.js).
// Dazu Push-Benachrichtigungen.
const CACHE = 'aldenios-v26';
const FONTS = 'aldenios-fonts', IMAGES = 'aldenios-img', KEEP = [CACHE, FONTS, IMAGES, 'aldenios-data'];
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/i18n.js', 'js/food.js', 'js/shop.js', 'js/words.js', 'js/marks.js', 'js/config.js', 'js/store.js', 'js/vendor/supabase.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) e.respondWith(shell(e.request));
  else if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) e.respondWith(cacheFirst(e.request, FONTS, url.href, 40));
  // Bildadressen enthalten einen befristeten Schlüssel (?token=…); gemerkt wird das Bild ohne ihn
  else if (url.pathname.startsWith('/storage/v1/object/sign/recipe-images/')) e.respondWith(cacheFirst(e.request, IMAGES, url.origin + url.pathname, 300));
});

// App-Dateien: Netz zuerst und am Browser-Cache vorbei (Pages cacht 10 Min.), damit Updates sofort ankommen; offline aus dem Cache.
// Hängt das Netz länger als 3 s, startet die App aus dem Cache, dann auch mit allen übrigen Dateien von dort.
let slowUntil = 0;
async function shell(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
  if (cached && req.mode !== 'navigate' && Date.now() < slowUntil) return cached;
  const net = fetch(req, { cache: 'no-cache' }).then((r) => { if (r.ok) cache.put(req, r.clone()); return r; });
  if (!cached) return net;
  let timer;
  const wait = new Promise((ok) => { timer = setTimeout(() => { slowUntil = Date.now() + 15e3; ok(cached); }, 3000); });
  return Promise.race([net.catch(() => cached), wait]).finally(() => clearTimeout(timer));
}
async function cacheFirst(req, name, key, max) {
  const hit = await (await caches.open(name)).match(key);
  if (hit) return hit;
  const r = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
  if (r.ok) {
    const cache = await caches.open(name), keys = await cache.keys();
    if (keys.length >= max) await cache.delete(keys[0]);
    await cache.put(key, r.clone()).catch(() => {});
  }
  return r;
}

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
