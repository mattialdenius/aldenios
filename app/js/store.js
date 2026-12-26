// Letzter Stand für die Anzeige ohne Netz: eine Kopie der geladenen Daten auf diesem Gerät (Cache-Speicher des Browsers).
// Die Cache-Namen kennt auch sw.js: Bilder und Daten überleben dort ein App-Update.
const DATA = 'aldenios-data', IMAGES = 'aldenios-img', KEY = 'letzter-stand.json';
const VERSION = 1; // hochzählen, wenn sich der Aufbau der Kopie ändert; ältere Kopien werden dann ignoriert
let queue = Promise.resolve(); // Schreiben und Löschen nacheinander, damit nach dem Abmelden nichts übrig bleibt

const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error(e)));

export async function readSnapshot() {
  try {
    const r = await caches.match(KEY, { cacheName: DATA }); // legt nach dem Abmelden keinen leeren Speicher an
    const s = r ? await r.json() : null;
    return s?.v === VERSION ? s : null;
  } catch (e) { console.error(e); return null; }
}
export const writeSnapshot = (data) => enqueue(async () => (await caches.open(DATA)).put(KEY, new Response(JSON.stringify({ v: VERSION, ...data }))));
export const clearSnapshot = () => enqueue(async () => { await Promise.all([caches.delete(DATA), caches.delete(IMAGES)]); });
