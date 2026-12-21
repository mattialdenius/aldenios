// Tagesmarkierungen im Kalender: Schulferien Baden-Württemberg (später auch Kita-Schließtage).
// Keine Termine: nur farbige Markierung der Datumskachel/-zahl, nicht im Google Kalender, nicht im Briefing.
// Neue Art hinzufügen: eine Quelle in SOURCES ergänzen, die Einträge { from, to, kind, key?, name? } liefert,
// plus Farbe in app.css (.mk-<kind>) und Name in i18n (marks.<kind>).

// Fester Grundbestand (Quelle: KMK-Ferienkalender / Kultusministerium BW). Endtag jeweils einschließlich.
// Spätere Jahre lädt die App automatisch von OpenHolidays nach.
const FERIEN_BW = [
  ['2025-10-27', '2025-10-31', 'herbst'], ['2025-12-22', '2026-01-05', 'weihnacht'],
  ['2026-03-30', '2026-04-11', 'ostern'], ['2026-05-26', '2026-06-05', 'pfingsten'], ['2026-07-30', '2026-09-12', 'sommer'],
  ['2026-10-26', '2026-10-31', 'herbst'], ['2026-12-23', '2027-01-09', 'weihnacht'],
  ['2027-03-25', '2027-03-25', 'ostern'], ['2027-03-30', '2027-04-03', 'ostern'], ['2027-05-18', '2027-05-29', 'pfingsten'], ['2027-07-29', '2027-09-11', 'sommer'],
  ['2027-11-02', '2027-11-06', 'herbst'], ['2027-12-23', '2028-01-08', 'weihnacht'],
  ['2028-04-18', '2028-04-22', 'ostern'], ['2028-06-06', '2028-06-17', 'pfingsten'], ['2028-07-27', '2028-09-09', 'sommer'],
  ['2028-10-30', '2028-11-03', 'herbst'], ['2028-12-23', '2029-01-05', 'weihnacht'],
].map(([from, to, key]) => ({ from, to, kind: 'ferien', key }));

// Ferienname → Schlüssel (für die Übersetzung)
const keyOf = (name) => {
  const n = String(name).toLowerCase();
  return n.includes('herbst') ? 'herbst' : n.includes('weihnacht') ? 'weihnacht' : n.includes('oster') ? 'ostern'
    : n.includes('pfingst') ? 'pfingsten' : n.includes('sommer') ? 'sommer' : /winter|fasching|fastnacht/.test(n) ? 'winter' : null;
};

// OpenHolidays (frei, ohne Schlüssel): Schulferien BW eines Jahres, 30 Tage im Browser zwischengespeichert
const OH = 'https://openholidaysapi.org/SchoolHolidays?countryIsoCode=DE&subdivisionCode=DE-BW&languageIsoCode=DE';
async function ferienYear(y) {
  const ck = `ferien-bw-${y}`;
  try { const c = JSON.parse(localStorage.getItem(ck) || 'null'); if (c && Date.now() - c.at < 30 * 864e5) return c.list; } catch { /* neu laden */ }
  const r = await fetch(`${OH}&validFrom=${y}-01-01&validTo=${y}-12-31`);
  if (!r.ok) throw new Error(`OpenHolidays ${r.status}`);
  const list = (await r.json()).map((h) => {
    const name = (h.name || []).find((x) => x.language === 'DE')?.text || h.name?.[0]?.text || '';
    return { from: h.startDate, to: h.endDate, kind: 'ferien', key: keyOf(name), name };
  }).filter((h) => h.from && h.to);
  localStorage.setItem(ck, JSON.stringify({ at: Date.now(), list }));
  return list;
}

const SOURCES = {
  ferien: async (years) => {
    const out = [];
    for (const y of years) {
      // Online-Daten haben Vorrang; ohne Netz oder bei Fehlern gilt der feste Grundbestand
      let list = null;
      try { list = await ferienYear(y); } catch { /* Grundbestand */ }
      if (!list?.length) list = FERIEN_BW.filter((h) => h.from.slice(0, 4) <= String(y) && h.to.slice(0, 4) >= String(y));
      out.push(...list);
    }
    return out;
  },
};

export function setupMarks() {
  let marks = FERIEN_BW.slice();
  const loaded = new Set();
  // Jahre des sichtbaren Zeitraums nachladen; true, wenn sich etwas geändert hat
  async function loadMarks(from, to) {
    const years = [];
    for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) if (!loaded.has(y)) years.push(y);
    if (!years.length) return false;
    years.forEach((y) => loaded.add(y));
    const fresh = (await Promise.all(Object.values(SOURCES).map((src) => src(years).catch(() => [])))).flat();
    const inYears = (m) => years.some((y) => m.from.slice(0, 4) <= String(y) && m.to.slice(0, 4) >= String(y));
    const key = (m) => `${m.kind}|${m.from}|${m.to}`;
    const seen = new Set();
    marks = [...marks.filter((m) => !inYears(m) || m.kind !== 'ferien'), ...fresh].filter((m) => !seen.has(key(m)) && seen.add(key(m)));
    return true;
  }
  const marksOn = (d) => marks.filter((m) => m.from <= d && d <= m.to);
  return { loadMarks, marksOn };
}
