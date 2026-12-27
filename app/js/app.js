// AldenIOs – Familien-Dashboard
import { createClient } from './vendor/supabase.js'; // liegt der App bei, damit sie auch ohne Netz startet
import { SUPABASE_URL, SUPABASE_ANON_KEY, DEFAULT_LOCATION, DEFAULT_PLACES, VAPID_PUBLIC_KEY } from './config.js';
import { T, WEATHER } from './i18n.js';
import { setupFood } from './food.js';
import { setupShop } from './shop.js';
import { setupMarks } from './marks.js';
import { readSnapshot, writeSnapshot, clearSnapshot } from './store.js';

const $app = document.getElementById('app');
const $dlg = document.getElementById('dlg');
const configured = !SUPABASE_URL.includes('DEIN-PROJEKT') && !SUPABASE_ANON_KEY.includes('DEIN_');
const online = () => navigator.onLine !== false;
// Alle Abfragen laufen hierüber: Lesen bricht bei hängendem Netz nach 15 s ab, und Änderungen werden gezählt (siehe steady)
let writes = 0, writing = 0;
async function netFetch(input, init = {}) {
  const url = String(input?.url ?? input), method = (init.method || 'GET').toUpperCase();
  const auth = url.includes('/auth/v1/token');
  // Anmeldung erst erneuern, wenn wieder Netz da ist: Fehlversuche würden sie danach eine Minute lang sperren
  if (auth && !online()) await new Promise((ok) => window.addEventListener('online', ok, { once: true }));
  const read = method === 'GET' || auth || url.includes('/rpc/my_key');
  if (!read) { writes++; writing++; }
  try {
    return await fetch(input, read && !init.signal ? { ...init, signal: AbortSignal.timeout(15e3) } : init);
  } catch (e) {
    throw e?.name === 'TimeoutError' ? new DOMException('Timeout', 'AbortError') : e; // AbortError: supabase-js wiederholt nicht
  } finally { if (!read) { writes++; writing--; } }
}
const AUTH_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`; // Standardname von supabase-js
const sb = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storageKey: AUTH_KEY }, global: { fetch: netFetch } }) : null;
// Wer ist auf diesem Gerät angemeldet? Geht auch ohne Netz.
function storedUid() { try { return JSON.parse(localStorage.getItem(AUTH_KEY))?.user?.id ?? null; } catch { return null; } }

// ---------- Zustand ----------
const S = {
  session: null, me: null, members: [], lang: localStorage.getItem('lang') || 'de',
  // Tab und Liste bleiben beim Neuladen erhalten (sessionStorage: gilt nur für dieses Fenster)
  tab: ['heute', 'tasks', 'cal', 'food'].includes(sessionStorage.getItem('tab')) ? sessionStorage.getItem('tab') : 'heute', day: 0, weekOffset: 0, monthOffset: 0, calView: localStorage.getItem('calView') === 'month' ? 'month' : 'week', list: null, sort: localStorage.getItem('sort') || 'urg',
  // Filter der Aufgaben auf der Startseite: alle | privat | dienstlich (bleibt auf dem Gerät gespeichert)
  urgFilter: ['all', 'privat', 'dienstlich'].includes(localStorage.getItem('urgFilter')) ? localStorage.getItem('urgFilter') : 'all',
  tasks: [], subs: [], birthdays: [], location: DEFAULT_LOCATION, places: DEFAULT_PLACES,
  notices: [], push: 'off',
  // Abgleich: stale = null (aktuell) | 'offline' | 'error'; syncAt = letzter vollständiger Abgleich; live = in dieser Sitzung verbunden
  stale: null, syncing: false, syncAt: null, live: false,
  evRanges: [], evError: false, meals: [], mealError: false, weather: null, weatherError: false,
  // Wettervorschau: wie viele der nächsten Tage gezeigt werden (1–7, bleibt auf dem Gerät gespeichert)
  wxDays: [1, 2, 3, 4, 5, 6, 7].includes(Number(localStorage.getItem('wxDays'))) ? Number(localStorage.getItem('wxDays')) : 7,
};
const t = () => T[S.lang];

// ---------- Helfer ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
function addInterval(s, n, unit) {
  const d = parse(s);
  if (unit === 'day') d.setDate(d.getDate() + n);
  else if (unit === 'week') d.setDate(d.getDate() + 7 * n);
  else if (unit === 'month') { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
  else if (unit === 'year') d.setFullYear(d.getFullYear() + n);
  return ymd(d);
}
const fmt = (s, opts) => parse(s).toLocaleDateString(t().locale, opts);
const mondayOf = (s) => { const d = parse(s); const wd = (d.getDay() + 6) % 7; return addDays(s, -wd); };
let toastTimer;
function toast(msg) { 
  const el = document.getElementById('toast'); el.textContent = msg;
  // Als Popover liegt der Hinweis auch über einem offenen Fenster
  if (el.showPopover) { el.popover = 'manual'; if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); }
  el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
const isNet = (e) => !online() || /failed to fetch|load failed|network|abort|timeout/i.test(`${e?.name} ${e?.message ?? e}`);
function fail(e) { console.error(e); toast(isNet(e) ? t().offline : (e?.message || String(e))); }
// Fehler beim Laden im Hintergrund: kein Hinweis-Pop-up, die Statuszeile zeigt den Stand
let netFailed = false;
function loadFail(e) { console.error(e); if (isNet(e)) netFailed = true; return false; }
// Hat jemand während des Ladens etwas geändert (z. B. abgehakt), noch einmal laden, damit der alte Stand es nicht überschreibt
async function steady(load) {
  for (let i = 0; ; i++) { const n = writes, ok = await load(); if (i === 2 || (n === writes && !writing)) return ok; }
}

const I = {
  bell: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  home: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><circle cx="12" cy="14" r="2.5"/></svg>',
  left: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  check: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>`,
  plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  move: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  edit: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  cloud: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M7 17a4 4 0 0 1 .5-8 5 5 0 0 1 9.6 1.5A3.5 3.5 0 0 1 17 17z"/></svg>',
  meal: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M9 7c0-1 1-1 1-2M13 7c0-1 1-1 1-2"/></svg>',
  gift: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M4 14h16M12 10v10M12 10c-2-4-6-3-5 0M12 10c2-4 6-3 5 0"/></svg>',
  tabHome: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  tabTasks: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/></svg>',
  tabFood: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h18a9 9 0 0 1-18 0z"/><path d="M8 8c0-1.2 1-1.2 1-2.4M12 8c0-1.2 1-1.2 1-2.4M16 8c0-1.2 1-1.2 1-2.4"/></svg>',
  mealBig: '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M9 7c0-1 1-1 1-2M13 7c0-1 1-1 1-2"/></svg>',
  link: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  mealSmall: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M9 7c0-1 1-1 1-2M13 7c0-1 1-1 1-2"/></svg>',
  tabCal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  drop: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/></svg>',
  plusBig: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
};
// Wettersymbol passend zum WMO-Code
function wIcon(code, s = 40, night = false) {
  const c = '<path d="M7 15h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.5-1A4.5 4.5 0 0 0 7 15z"/>';
  let p;
  if (night && (code === 0 || code === 1)) p = '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>';
  else if (code === 0 || code === 1) p = '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>';
  else if (night && code === 2) p = c;
  else if (code === 2) p = '<path d="M8 3.5v1.2M3.5 8h1.2M4.8 4.8l.9.9M12 6.2a4 4 0 0 0-7 3.3"/><path d="M9 19h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.5-.8A3.9 3.9 0 0 0 9 19z"/>';
  else if ((code >= 71 && code <= 77) || code === 85 || code === 86) p = c + '<circle cx="9" cy="18.5" r="1.1" fill="currentColor"/><circle cx="12" cy="21" r="1.1" fill="currentColor"/><circle cx="15" cy="18.5" r="1.1" fill="currentColor"/>';
  else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) p = c + '<path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3"/>';
  else if (code >= 95) p = c + '<path d="M12 16l-2 4h3l-2 3"/>';
  else if (code === 45 || code === 48) p = '<path d="M4 9h16M3 13h18M5 17h14"/>';
  else p = c;
  return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

// Art des Wetters für die Farbe des Symbols
function wKind(code) {
  if (code === 0 || code === 1 || code === 2) return 'sun';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain';
  return 'cloud';
}

// ---------- Listen ----------
function listsFor() {
  const me = S.me.key, other = me === 'matti' ? 'malin' : 'matti';
  return [
    { id: `${me}:privat`, owner: me, scope: 'privat' },
    { id: `${me}:dienstlich`, owner: me, scope: 'dienstlich' },
    { id: `${other}:privat`, owner: other, scope: 'privat' },
    { id: 'familie', owner: null, scope: 'familie' },
  ];
}
const memberName = (key) => S.members.find((m) => m.key === key)?.name ?? key;
const listLabel = (l) => (l.scope === 'familie' ? t().family : `${memberName(l.owner)} · ${t()[l.scope]}`);
// Farbe je Liste: Person (privat), Violett (dienstlich), Grün (Familie)
const listColor = (l) => (l.scope === 'dienstlich' ? 'var(--work-fg)' : l.owner ? `var(--${l.owner})` : 'var(--fam)');
const ALL = 'alle';
// Alle Aufgaben, die man sehen darf: genau die aus den eigenen sichtbaren Listen (keine fremden dienstlichen)
const visibleTasks = () => { const ls = listsFor(); return S.tasks.filter((x) => ls.some((l) => inList(x, l))); };
function taskCat(x) {
  const l = listsFor().find((k) => k.id === taskListId(x)) || { owner: x.owner, scope: x.scope };
  return { color: listColor(l), label: l.scope === 'familie' ? t().family : `${memberName(l.owner)} · ${x.also_other ? t().bothLists : t()[l.scope]}` };
}
function catTag(x) { const c = taskCat(x); return `<span class="tag cat" style="--c:${c.color}">${esc(c.label)}</span>`; }
// Kalender: offene Aufgaben mit Fälligkeitsdatum an diesem Tag (nur in der App, gleiche Sichtbarkeit wie „Alle Aufgaben“)
function tasksDueOn(date) {
  return sortTasks(visibleTasks().filter((x) => !x.done && x.due === date)).map((x) => {
    const c = taskCat(x);
    return { task: true, id: x.id, title: x.title, cal: 'task', color: c.color, catLabel: c.label, time: '', date };
  });
}
function calEntriesOn(date) { const evs = eventsOn(date); return evs === null ? null : [...evs, ...tasksDueOn(date)]; }
const evDot = (e) => (e.task ? `<span class="d d-task" style="--c:${e.color}"></span>` : `<span class="d b-${esc(e.cal)}"></span>`);
// Tageskarten auf Heute: ein Punkt je Termin in der Kalenderfarbe; ab 6 Terminen vier Punkte und der Rest als Zahl
const dayDots = (evs) => (evs.length > 5 ? evs.slice(0, 4).map(evDot).join('') + `<span class="dmore">+${evs.length - 4}</span>` : evs.map(evDot).join(''));
function inList(task, l) {
  if (l.scope === 'familie') return task.scope === 'familie';
  if (task.owner !== l.owner) return false;
  if (task.scope === l.scope) return true;
  return task.also_other && task.scope !== 'familie';
}
const ownerKey = (task) => task.owner || 'familie';

// ---------- Daten laden ----------
async function fnFetch(name, params, opts = {}) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error(t().offline);
  const url = `${SUPABASE_URL}/functions/v1/${name}${params ? '?' + new URLSearchParams(params) : ''}`;
  const r = await netFetch(url, { ...opts, headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`);
  return j;
}

async function loadTasks() {
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data, error } = await sb.from('tasks').select('*').or(`done.eq.false,done_at.gte.${since}`);
  if (error) return loadFail(error);
  const ids = data.map((x) => x.id);
  let subs = [];
  if (ids.length) {
    const r = await sb.from('subtasks').select('*').in('task_id', ids).order('position');
    if (r.error) return loadFail(r.error);
    subs = r.data;
  }
  S.tasks = data; S.subs = subs;
  return true;
}

async function loadEvents(from, to) {
  if (S.evRanges.some((r) => r.from <= from && r.to >= to && Date.now() - r.at < 5 * 60e3)) return true;
  try {
    const j = await fnFetch('calendar', { from: addDays(from, -1), to: addDays(to, 1) });
    const list = [];
    for (const e of j.events) {
      // Dienstliche Termine des anderen ausblenden (filtert auch schon die calendar-Function)
      if (e.work && e.cal !== 'familie' && e.cal !== S.me.key) continue;
      if (e.allDay) {
        for (let d = e.start; d < e.end; d = addDays(d, 1)) list.push({ ...e, date: d, time: '' });
      } else {
        const s = new Date(e.start);
        list.push({ ...e, date: ymd(s), time: `${pad(s.getHours())}:${pad(s.getMinutes())}`, durationMin: Math.round((new Date(e.end) - s) / 60e3) });
      }
    }
    S.evRanges = S.evRanges.filter((r) => !(r.from >= from && r.to <= to));
    S.evRanges.push({ from, to, list, at: Date.now() });
    S.evError = false; return true;
  } catch (e) { S.evError = true; return loadFail(e); }
}
// Geladene Termine bleiben sichtbar, gelten aber als veraltet und werden beim nächsten Laden ersetzt
const expireEvents = () => { for (const r of S.evRanges) r.at = 0; };
function eventsOn(date) {
  const r = [...S.evRanges].reverse().find((x) => x.from <= date && x.to >= date);
  if (!r) return null;
  const evs = r.list.filter((e) => e.date === date).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  // Im Dashboard eingetragene Geburtstage zuerst; doppelte (schon als Google-Termin vorhanden) weglassen
  const bdays = birthdaysOn(date).filter((b) => !evs.some((e) => e.title.toLowerCase().includes(b.name.toLowerCase())));
  return [...bdays, ...evs];
}
function birthdaysOn(date) {
  const y = Number(date.slice(0, 4)), md = date.slice(5);
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return S.birthdays.filter((b) => {
    const bmd = `${pad(b.month)}-${pad(b.day)}`;
    return bmd === md || (!leap && bmd === '02-29' && md === '02-28');
  }).map((b) => {
    const age = b.year ? y - b.year : null;
    return { title: age ? `${b.name} (${age})` : b.name, name: b.name, cal: 'bday', bday: true, time: '', date };
  });
}

// Rezeptbilder liegen im privaten Speicher; die Adressen gelten nur befristet und werden pro Sitzung gemerkt.
const imgUrls = new Map();
let oldImgUrls = new Map(); // aus dem letzten Stand: abgelaufen, aber der Service Worker erkennt das Bild daran
async function imageUrls(paths) {
  const missing = [...new Set(paths.filter((p) => p && !imgUrls.has(p)))];
  if (missing.length) {
    const { data, error } = await sb.storage.from('recipe-images').createSignedUrls(missing, 12 * 3600);
    if (error) console.error(error);
    for (const x of data ?? []) if (x.signedUrl) imgUrls.set(x.path, x.signedUrl);
  }
}
const imgUrl = (path) => (path ? imgUrls.get(path) ?? oldImgUrls.get(path) ?? null : null);

// Essensplan für einen Zeitraum laden (Standard: gestern bis in drei Wochen) und in S.meals einsortieren
async function loadMeals(from = addDays(today(), -1), to = addDays(today(), 21)) {
  if (!online()) return loadFail(new Error('offline'));
  const { data, error } = await sb.from('meal_days')
    .select('date,notes,meal_dishes(position,label,recipe_id,recipe:recipes(id,name,type,image_path))')
    .gte('date', from).lte('date', to);
  if (error) { S.mealError = true; return loadFail(error); }
  S.mealError = false;
  const fresh = data.map((d) => {
    const out = { date: d.date, main: [], sides: [], other: [], notes: d.notes || '', image: null, dishes: [] };
    for (const x of [...d.meal_dishes].sort((a, b) => a.position - b.position)) {
      const r = x.recipe, name = r?.name ?? x.label;
      if (!name) continue;
      out.dishes.push({ recipe_id: r ? x.recipe_id : null, label: r ? null : x.label, name, type: r?.type ?? null });
      if (r?.type === 'Beilage') out.sides.push(name);
      else if (!r || r.type === 'Hauptspeise') { out.main.push(name); }
      else out.other.push(name);
      if (!out.image && r?.image_path && r.type !== 'Beilage') out.image = r.image_path;
    }
    return out;
  });
  S.meals = [...S.meals.filter((m) => m.date < from || m.date > to), ...fresh];
  await imageUrls(fresh.map((m) => m.image));
  return true;
}
const mealOn = (date) => S.meals.find((m) => m.date === date);

async function loadSettings() {
  const { data } = await sb.from('settings').select('*').in('key', ['weather_location', 'weather_places']);
  for (const r of data || []) {
    if (r.key === 'weather_location' && r.value) S.location = r.value;
    if (r.key === 'weather_places' && Array.isArray(r.value)) S.places = r.value;
  }
}
async function loadWeather() {
  const L = S.location;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${L.lat}&longitude=${L.lon}&current=temperature_2m,weather_code&hourly=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=8`;
    const r = await netFetch(u); if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
    S.weather = await r.json(); S.weatherOf = `${L.lat},${L.lon}`; S.weatherError = false; return true;
  } catch (e) {
    S.weatherError = true;
    if (S.weatherOf !== `${L.lat},${L.lon}`) S.weather = null; // nie das Wetter eines anderen Orts zeigen
    return loadFail(e);
  }
}
async function loadBirthdays() {
  const { data, error } = await sb.from('birthdays').select('*');
  if (!error) S.birthdays = data;
}

// ---------- Hinweise (neue Familientermine) und Push ----------
async function loadNotices() {
  const { data, error } = await sb.from('notices').select('*').is('read_at', null).order('created_at');
  if (error) { console.error(error); return; }
  S.notices = data || [];
  syncBadge();
}
// Punkt/Zahl am App-Symbol und offene Benachrichtigungen an die ungelesenen Hinweise angleichen
async function syncBadge() {
  const n = S.notices.length;
  try { if (navigator.setAppBadge) await (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()); } catch { /* nicht unterstützt */ }
  if (n || !('serviceWorker' in navigator)) return;
  try { const reg = await navigator.serviceWorker.getRegistration(); for (const x of (await reg?.getNotifications()) || []) x.close(); } catch { /* egal */ }
}
function noticeWhen(n) {
  if (n.all_day) return `${fmt(n.ev_start, { weekday: 'short', day: 'numeric', month: 'short' })} · ${t().allDay}`;
  const d = new Date(n.ev_start);
  return `${fmt(ymd(d), { weekday: 'short', day: 'numeric', month: 'short' })}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const noticeDate = (n) => (n.all_day ? n.ev_start : ymd(new Date(n.ev_start)));
function noticeBar() {
  const L = t();
  const items = S.notices.map((n) => `<div class="notice glass" role="status">
      <span class="nicon">${I.bell}</span>
      <button class="ntext" data-a="noticeopen" data-v="${esc(n.id)}" aria-label="${esc(L.nShow)}"><span class="small muted">${esc(n.by_member ? L.nNew(memberName(n.by_member)) : L.nNewAnon)}</span><strong>${esc(n.title)}</strong><span class="small">${esc(noticeWhen(n))}</span></button>
      <button class="nclose" data-a="noticeread" data-v="${esc(n.id)}" aria-label="${esc(L.nDismiss)}">${I.x}</button></div>`).join('');
  const all = S.notices.length > 1 ? `<button class="link nall" data-a="noticeread" data-v="all">${esc(L.nAllRead)}</button>` : '';
  return S.notices.length ? `<div class="notices">${items}${all}</div>` : '';
}
async function markRead(ids) {
  if (!online()) return;
  const before = S.notices;
  S.notices = S.notices.filter((n) => !ids.includes(n.id)); render(); syncBadge();
  const { error } = await sb.from('notices').update({ read_at: new Date().toISOString() }).in('id', ids);
  if (error) { S.notices = before; render(); syncBadge(); fail(error); }
}

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64ToBytes = (b) => { const s = atob((b + '='.repeat((4 - (b.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
async function pushSub() { const reg = await navigator.serviceWorker.ready; return reg.pushManager.getSubscription(); }
async function savePushSub(sub) {
  const j = sub.toJSON();
  const { error } = await sb.rpc('save_push_sub', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  if (error) throw error;
}
// Status dieses Geräts: on | off | denied | unsupported. Ist Push erlaubt, wird die Anmeldung beim Start aufgefrischt.
async function checkPush() {
  if (!pushSupported()) { S.push = 'unsupported'; return; }
  if (Notification.permission === 'denied') { S.push = 'denied'; return; }
  try {
    let sub = await pushSub();
    if (!sub && Notification.permission === 'granted' && localStorage.getItem('push') === 'on') sub = await subscribe();
    if (sub) await savePushSub(sub);
    S.push = sub ? 'on' : 'off';
  } catch (e) { console.error(e); S.push = 'off'; }
}
async function subscribe() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY) });
}
async function enablePush() {
  if (!pushSupported()) { S.push = 'unsupported'; return; }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { S.push = perm === 'denied' ? 'denied' : 'off'; return; }
  const sub = (await pushSub()) || (await subscribe());
  await savePushSub(sub);
  localStorage.setItem('push', 'on'); S.push = 'on'; toast(t().pushEnabled);
}
async function disablePush() {
  localStorage.setItem('push', 'off');
  const sub = pushSupported() ? await pushSub() : null;
  if (sub) { await sb.rpc('drop_push_sub', { p_endpoint: sub.endpoint }); await sub.unsubscribe(); }
  S.push = pushSupported() && Notification.permission === 'denied' ? 'denied' : 'off';
}
function pushSection() {
  const L = t(), st = S.push;
  const msg = st === 'on' ? L.pushOn : st === 'denied' ? L.pushDenied : st === 'unsupported' ? L.pushUnsupported : L.pushOff;
  const btns = st === 'on' ? `<button class="secondary" data-a="pushtest">${L.pushTest}</button><button class="secondary" data-a="pushoff">${L.pushDisable}</button>`
    : st === 'unsupported' ? '' : `<button class="primary" data-a="pushon">${L.pushEnable}</button>`;
  return `<section class="pushbox"><h3>${I.bell} ${L.pushTitle}</h3><p class="small muted">${L.pushWhy}</p><p class="small">${msg}</p>${btns ? `<div class="btnrow">${btns}</div>` : ''}</section>`;
}
// Einmalige Frage auf der Startseite, solange dieses Gerät noch nicht gefragt wurde
const pushAskCard = () => (S.push === 'off' && pushSupported() && Notification.permission === 'default' && !localStorage.getItem('push')
  ? `<section class="pushask glass"><span class="nicon">${I.bell}</span><span class="grow">${esc(t().pushAsk)}</span><button class="secondary" data-a="pushlater">${t().pushLater}</button><button class="primary" data-a="pushon">${t().pushEnable}</button></section>` : '');

// Alles neu laden. Bis dahin (und wenn es nicht klappt) bleibt der letzte Stand sichtbar.
async function loadAll() {
  const from = today(), to = addDays(from, 6);
  netFailed = false; expireEvents(); S.food.fresh = false; S.shop.fresh = false;
  const core = await Promise.all([steady(loadTasks), loadEvents(from, to), loadSettings().then(loadWeather), loadMeals(),
    loadBirthdays(), loadNotices(), S.tab === 'cal' ? loadCal() : null, S.tab === 'food' ? loadFoodTab() : null]);
  S.stale = netFailed || !online() ? 'offline' : core.includes(false) ? 'error' : null;
}
// Auch laden, was gerade nicht zu sehen ist, damit es ohne Netz da ist: Rezepte, Einkauf, Kalender für diesen Monat und die nächsten 5 Wochen
async function loadRest() {
  const p = parse(today()), first = mondayOf(ymd(new Date(p.getFullYear(), p.getMonth(), 1, 12))), last = addDays(first, 41), min = addDays(today(), 35);
  const end = last > min ? last : min;
  const rest = await Promise.all([loadFoodTab(true), loadEvents(first, end), loadMeals(first, end)]);
  if (!rest.includes(false)) S.syncAt = Date.now();
}
let refreshing = null, refreshAgain = false, lastLoad = 0;
function refresh() { return (refreshing ??= doRefresh().catch(loadFail).finally(() => { refreshing = null; if (refreshAgain) { refreshAgain = false; refresh(); } })); }
async function doRefresh() {
  lastLoad = Date.now();
  if (!online()) { S.stale = 'offline'; renderBg(); return; }
  const slow = setTimeout(() => { S.syncing = true; renderBg(); }, 1500);
  try {
    if (!S.live) {
      const st = await connect();
      if (st !== 'ok') { S.stale = st === 'out' ? null : st; return; }
      S.live = true;
    }
    await loadAll();
    clearTimeout(slow); S.syncing = false; renderBg();
    goLive();
    if (!S.stale) await loadRest();
  } finally { clearTimeout(slow); S.syncing = false; renderBg(); }
}
// Im Hintergrund neu zeichnen, aber niemandem das Eingabefeld unter den Fingern wegziehen
let bgWaiting = false;
const typing = () => !!document.activeElement?.closest?.('#app form, #app input, #app textarea, #app select');
function renderBg() { if (typing()) bgWaiting = true; else { bgWaiting = false; render(); } }
document.addEventListener('focusout', () => setTimeout(() => { if (bgWaiting) renderBg(); }, 300));

// ---------- Letzter Stand auf dem Gerät ----------
let saveTimer = null, leaving = false;
function takeSnapshot() {
  const min = addDays(today(), -7), max = addDays(today(), 70), covered = new Set();
  // Nur Zeiträume behalten, die noch sichtbare Tage beisteuern (neuere überdecken ältere)
  const evRanges = [...S.evRanges].reverse().filter((r) => {
    let adds = false;
    for (let d = r.from > min ? r.from : min; d <= r.to && d <= max; d = addDays(d, 1)) if (!covered.has(d)) { covered.add(d); adds = true; }
    return adds;
  }).reverse();
  const { recipes, cooked, loaded } = S.food, { items, wishes, pantry, cats, words, days, loaded: shopLoaded } = S.shop;
  return {
    uid: S.session.user.id, email: S.session.user.email, syncAt: S.syncAt, me: S.me, members: S.members,
    data: { tasks: S.tasks, subs: S.subs, birthdays: S.birthdays, location: S.location, places: S.places, notices: S.notices, evRanges, meals: S.meals.filter((m) => m.date >= addDays(min, -30)), weather: S.weather, weatherOf: S.weatherOf },
    food: { recipes, cooked: [...cooked], loaded }, shop: { items, wishes, pantry, cats, words, days, loaded: shopLoaded },
    images: [...new Map([...oldImgUrls, ...imgUrls])],
  };
}
function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  // Erst speichern, wenn einmal alles geladen war: sonst sähe eine halbe Kopie wie „keine Aufgaben“ aus
  if (S.me && S.live && S.syncAt && !leaving) writeSnapshot(takeSnapshot());
}
function saveSoon() { if (S.live && S.syncAt) saveTimer ??= setTimeout(saveNow, 1500); }
function restoreSnapshot(p) {
  Object.assign(S, p.data, { syncAt: p.syncAt, members: p.members, session: { user: { id: p.uid, email: p.email } } });
  expireEvents();
  Object.assign(S.food, p.food, { cooked: new Map(p.food.cooked) });
  shop.restore(p.shop);
  oldImgUrls = new Map(p.images);
  setMe(p.me);
}
async function forget() { clearTimeout(saveTimer); saveTimer = null; S.syncAt = null; await clearSnapshot(); }

// Statuszeile: nur sichtbar, wenn das Gezeigte nicht aktuell ist
function standText() {
  if (!S.syncAt) return '';
  const L = t(), d = new Date(S.syncAt), day = ymd(d), time = L.clock(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
  return `${L.asOf}: ${day === today() ? '' : day === addDays(today(), -1) ? `${L.yesterday}, ` : `${fmt(day, { day: 'numeric', month: 'short' })}, `}${time}`;
}
function statusBar() {
  const L = t(), text = S.syncing ? L.syncing : S.stale === 'offline' ? L.offlineShort : S.stale === 'error' ? L.syncError : '';
  if (!text) return '';
  return `<div class="netbar ${S.syncing ? 'busy' : ''}" role="status"><i></i><span>${esc([text, standText()].filter(Boolean).join(' · '))}</span></div>`;
}

// ---------- Ansichten ----------
function topbar() {
  return `<div class="hbar"><div class="brand-name"><img class="brand-logo" src="icons/icon-192.png" alt="">Alden<span>IOs</span></div>
    <div class="top-right">
      <div class="seg glass" role="group" aria-label="Sprache / Språk"><button data-a="lang" data-v="de" aria-pressed="${S.lang === 'de'}">DE</button><button data-a="lang" data-v="sv" aria-pressed="${S.lang === 'sv'}">SV</button></div>
      <button class="avatar ${esc(S.me.key)}" data-a="account" aria-label="${esc(t().account)}: ${esc(S.me.name)}">${esc(S.me.name[0])}</button>
    </div></div>`;
}
// Leiste unten: Heute, Aufgaben, Kalender, Essen und „+“
function dock() {
  const tabs = [['heute', I.tabHome], ['tasks', I.tabTasks], ['cal', I.tabCal], ['food', I.tabFood]];
  return `<nav class="dock glass" aria-label="${esc(t().nav)}">${tabs.map(([k, ic]) => `<button data-a="tab" data-v="${k}" class="${S.tab === k ? 'on' : ''}" ${S.tab === k ? 'aria-current="page"' : ''} aria-label="${esc(t()[k])}">${ic}<span>${esc(t()[k])}</span></button>`).join('')}
    <button class="dock-add" data-a="add" aria-label="${esc(t().add)}">${I.plusBig}</button></nav>`;
}

const evWho = (e) => (e.bday ? t().birthday : `${e.cal === 'familie' ? t().family : memberName(e.cal)}${e.work ? ' · ' + t().work : ''}`);
// Termine bearbeiten: Familie, eigener Kalender, beim anderen alles außer dienstlich
const canEditEv = (e) => !!e.id && !e.bday && !e.task && (e.cal === 'familie' || e.cal === S.me.key || !e.work);
const evKey = (e) => `${e.cal}|${e.id}`;
const evAttrs = (e) => (canEditEv(e) ? `data-a="evedit" data-v="${esc(evKey(e))}" role="button" tabindex="0" aria-label="${esc(t().editEvent + ': ' + e.title)}"` : '');
function findEv(key) {
  for (const r of [...S.evRanges].reverse()) { const e = r.list.find((x) => evKey(x) === key); if (e) return e; }
  return null;
}
function evRow(e) {
  const time = e.bday ? '' : e.time || t().allDay;
  return `<div class="evrow ${canEditEv(e) ? 'evedit' : ''}" ${evAttrs(e)}><div class="evicon ib-${esc(e.cal)}">${e.bday ? I.gift : `<span class="d b-${esc(e.cal)}"></span>`}</div>
    <div class="evtext"><div class="title">${esc(e.title)}</div><div class="small muted">${esc(evWho(e))}</div></div>
    <div class="evtime">${esc(time)}</div></div>`;
}

// Nächster Termin heute mit Countdown
function nextCard() {
  if (S.day !== 0) return '';
  const evs = eventsOn(today()); if (!evs) return '';
  const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  const e = evs.find((x) => x.time && Number(x.time.slice(0, 2)) * 60 + Number(x.time.slice(3)) >= nowM - 5);
  if (!e) return '';
  const diff = Number(e.time.slice(0, 2)) * 60 + Number(e.time.slice(3)) - nowM, L = t();
  const big = diff <= 0 ? L.now : diff < 60 ? `${diff}<small> ${L.inMin}</small>` : `${Math.floor(diff / 60)}<small> ${L.inHours}</small>${diff % 60 ? ` ${diff % 60}<small> ${L.inMin}</small>` : ''}`;
  return `<section class="nextcard"><div><div class="nlabel">${esc(L.next)} · ${esc(evWho(e))}</div><div class="ntitle">${esc(e.title)} ${esc(L.at)} ${esc(e.time)}</div></div><div class="nbig">${big}</div></section>`;
}

function heroHeute() {
  const L = t(), h = new Date().getHours();
  const greet = h < 11 ? L.greetMorning : h < 18 ? L.greetDay : L.greetEvening;
  const W = S.weather?.current?.time?.slice(0, 10) === today() ? S.weather.current : null; // kein „jetzt“ von gestern
  const wx = W ? `<button class="hweather" data-a="forecast" aria-label="${esc(L.weather)} · ${esc(L.forecastOpen)}">${wIcon(W.weather_code)}<span class="htemp">${Math.round(W.temperature_2m)}°</span><span class="hsub small">${esc((WEATHER[W.weather_code] || ['', ''])[S.lang === 'sv' ? 1 : 0])} · ${esc(S.location.name)}</span></button>` : '';
  return `<div class="hmain"><div><div class="hsub">${esc(greet)}, ${esc(S.me.name)}</div><h1>${esc(fmt(today(), { weekday: 'long' }))},<br>${esc(fmt(today(), { day: 'numeric', month: 'long' }))}</h1></div>${wx}</div>`;
}

function viewHeute() {
  const L = t(), d0 = today(), date = addDays(d0, S.day);
  const evs = eventsOn(date);
  const days = [...Array(7)].map((_, i) => {
    const d = addDays(d0, i), e = eventsOn(d), n = e ? e.length : null;
    const info = n === null ? '' : n === 0 ? L.free : `${n} ${n === 1 ? L.eventWord : L.eventsWord}${e.some((x) => x.bday) ? ` (${L.birthday})` : ''}`;
    const on = S.day === i;
    return `<button class="dcard ${on ? 'on' : 'glass'} tilt" data-a="day" data-v="${i}" ${on ? 'aria-current="date"' : ''} aria-label="${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}${info ? ': ' + esc(info) : ''}"><span class="dw">${esc(fmt(d, { weekday: 'short' }).replace('.', ''))}</span><span class="dn">${parse(d).getDate()}</span><span class="ddots">${n === null ? '…' : dayDots(e)}</span></button>`;
  }).join('');
  const evHtml = evs === null ? `<div class="${S.evError ? 'err' : 'muted'}">${S.evError ? L.eventsError : '…'}</div>`
    : evs.length === 0 ? `<div class="empty">${L.noEvents}</div>` : evs.map(evRow).join('');
  const head = S.day === 0 ? L.events : fmt(date, { weekday: 'long', day: 'numeric', month: 'long' });
  return {
    head: heroHeute(),
    lift: `<div class="days" role="group" aria-label="${esc(L.week)}">${days}</div>`,
    body: `<div class="row">
      <div class="grow col">
        ${nextCard()}
        <section class="card tilt" id="daypanel"><div class="chead"><h2>${esc(head)}</h2><button class="link" data-a="tab" data-v="cal">${L.cal}</button></div><div class="events">${evHtml}</div></section>
        <div class="only-narrow">${mealCard(date)}</div>
        ${urgentCard()}
      </div>
      <div class="side"><div class="only-wide">${mealCard(date)}</div>${weatherCard(date)}${birthdayCard()}</div>
    </div>`,
  };
}

function mealText(m) {
  if (!m) return null;
  // Notizen (z. B. "Potatismos" oder "Sushi datenight") ergänzen das Gericht oder ersetzen es, wenn nichts anderes geplant ist
  const main = m.main.length ? m.main.join(', ') : (m.sides[0] || m.other[0] || m.notes || '');
  const sides = m.main.length ? m.sides : m.sides.slice(1);
  const notes = main === m.notes ? '' : m.notes;
  return { main, sides: [...sides, ...(notes ? [notes] : [])].join(' · '), other: m.other.join(' · '), image: imgUrl(m.image) };
}
function mealCard(date) {
  const L = t(), m = mealText(mealOn(date)), n = mealText(mealOn(addDays(date, 1)));
  const title = date === today() ? L.mealToday : `${L.meal} · ${fmt(date, { weekday: 'short', day: 'numeric', month: 'short' })}`;
  let body;
  if (S.mealError && !S.meals.length) body = `<div class="err">${L.mealError}</div>`;
  else if (!m || !m.main) body = `<div class="muted">${L.noMeal}</div><div class="small plan-hint">${esc(L.planMeal)} ›</div>`;
  else body = `<div class="big">${esc(m.main)}</div>${m.sides ? `<div class="small muted">${esc(m.sides)}</div>` : ''}${m.other ? `<div class="small muted">${esc(m.other)}</div>` : ''}`;
  const next = n && n.main ? `<div class="small muted divider">${L.nextMeal}: ${esc(n.main)}${n.sides ? ' · ' + esc(n.sides) : ''}</div>` : '';
  return `<section class="card tilt mealcard" data-a="mealday" data-v="${date}" role="button" tabindex="0" aria-label="${esc(L.planMeal)}: ${esc(title)}"><div class="mealrow">${m?.image ? `<img class="mealimg" src="${esc(m.image)}" alt="" loading="lazy">` : `<div class="tile t-meal">${I.meal}</div>`}<div class="mealtext"><div class="label">${esc(title)}</div>${body}</div></div>${next}</section>`;
}

function weatherCard(date) {
  const W = S.weather, L = t();
  if (!W?.daily) return `<section class="card"><div class="label">${L.weather}</div><div class="${S.weatherError ? 'err' : 'muted'}">${S.weatherError ? L.weatherError : '…'}</div></section>`;
  const i = W.daily.time.indexOf(date);
  if (i < 0) return S.stale ? `<section class="card"><div class="label">${L.weather}</div><div class="muted">${L.weatherError}</div></section>` : '';
  const code = W.daily.weather_code[i];
  const hours = ['06', '09', '12', '15', '18'].map((h) => { const k = W.hourly.time.indexOf(`${date}T${h}:00`); if (k < 0) return `<div><span class="muted">${h}</span><b>–</b></div>`;
    const hc = W.hourly.weather_code?.[k], night = W.hourly.is_day?.[k] === 0;
    const ic = hc == null ? '' : `<span class="hicon w-${night && wKind(hc) === 'sun' ? (hc === 2 ? 'cloud' : 'night') : wKind(hc)}" title="${esc((WEATHER[hc] || ['', ''])[S.lang === 'sv' ? 1 : 0])}">${wIcon(hc, 20, night)}</span>`;
    return `<div><span class="muted">${h}</span>${ic}<b>${Math.round(W.hourly.temperature_2m[k])}°</b></div>`; }).join('');
  return `<section class="card tilt wxcard" data-a="forecast" role="button" tabindex="0" aria-label="${esc(L.weather)} · ${esc(L.forecastOpen)}">
    <div class="wtop">
      <div class="wleft"><div class="tile t-weather">${wIcon(code, 24)}</div><div><div class="label">${L.weather}</div><div class="small muted">${esc(S.location.name)} · <button class="linkbtn" data-a="place">${L.changePlace}</button></div></div></div>
      <div><div class="temp">${Math.round(W.daily.temperature_2m_max[i])}° <small>/ ${Math.round(W.daily.temperature_2m_min[i])}°</small></div><div class="small" style="text-align:right">${esc((WEATHER[code] || ['–', '–'])[S.lang === 'sv' ? 1 : 0])}</div></div>
    </div>
    <div class="hours">${hours}</div>
    <div class="wfoot small"><span class="muted">${L.rain}: ${W.daily.precipitation_probability_max[i] ?? 0} %</span><span class="wmore">${esc(L.forecastOpen)} ›</span></div>
  </section>`;
}

function upcomingBirthdays() {
  const d0 = today(), end = addDays(d0, 30), out = [];
  const y = Number(d0.slice(0, 4));
  for (const b of S.birthdays) {
    let next = `${y}-${pad(b.month)}-${pad(b.day)}`;
    if (next < d0) next = `${y + 1}-${pad(b.month)}-${pad(b.day)}`;
    if (next <= end) out.push({ id: b.id, name: b.name, date: next, age: b.year ? Number(next.slice(0, 4)) - b.year : null });
  }
  const re = /geburtstag|födelsedag|birthday|bday/i;
  for (const r of S.evRanges) for (const e of r.list) {
    if (re.test(e.title) && e.date >= d0 && e.date <= end && !out.some((o) => o.date === e.date && e.title.toLowerCase().includes(o.name.toLowerCase())))
      out.push({ name: e.title, date: e.date, age: null });
  }
  const seen = new Set();
  return out.filter((o) => { const k = o.name + o.date; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.date.localeCompare(b.date));
}
function birthdayCard() {
  const list = upcomingBirthdays(), L = t();
  const rows = list.length ? list.map((b) => `<div class="bday">${b.id ? `<button class="bname" data-a="bdel" data-v="${b.id}">${esc(b.name)}</button>` : `<span class="bname">${esc(b.name)}</span>`}${b.age ? `<span class="muted">· ${b.age}</span>` : ''}<span class="bdate">${esc(fmt(b.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span></div>`).join('')
    : `<div class="muted small">${L.noBirthdays}</div>`;
  return `<section class="card tilt"><div class="wleft"><div class="tile t-bday">${I.gift}</div><div class="label">${L.birthdays}</div></div>${rows}<div><button class="linkbtn" data-a="badd">+ ${L.addBirthday}</button></div></section>`;
}

// Aufgaben-Darstellung
function sortTasks(list) {
  const d0 = today();
  const late = (x) => (x.due && x.due < d0 ? 1 : 0);
  return [...list].sort((a, b) => S.sort === 'dur'
    ? a.duration - b.duration || b.urgency - a.urgency || (a.due || '9999').localeCompare(b.due || '9999')
    : late(b) - late(a) || b.urgency - a.urgency || (a.due || '9999').localeCompare(b.due || '9999'));
}
function repeatLabel(r) {
  if (!r) return '';
  const L = t();
  let s;
  if (S.lang === 'sv') s = r.every === 1 ? L.unit1[r.unit] : r.every === 2 ? `varannan ${L.unit[r.unit]}` : `var ${r.every}:e ${L.unit[r.unit]}`;
  else s = r.every === 1 ? L.unit1[r.unit] : `${L.every} ${r.every} ${L.unit[r.unit]}`;
  return r.mode === 'after' ? `${s} ${L.afterDone}` : s;
}
function chips(x, showOwner, cat = false) {
  const L = t(), late = x.due && x.due < today();
  const ok = ownerKey(x);
  return `<div class="tags">
    ${cat ? catTag(x) : ''}
    ${showOwner ? `<span class="tag t-${ok}">${esc(ok === 'familie' ? L.family : memberName(ok))}</span>` : ''}
    <span class="tag u${x.urgency}">${L.urg[x.urgency]}</span>
    <span class="tag">${L.dur[x.duration]}</span>
    ${x.due ? `<span class="tag ${late ? 'late' : ''}">${late ? L.overdue + ' · ' : L.due + ' '}${esc(fmt(x.due, { day: 'numeric', month: 'short' }))}</span>` : ''}
    ${x.also_other && !cat ? `<span class="tag t-work">${L.bothLists}</span>` : ''}
    ${x.repeat ? `<span class="tag t-rep">↻ ${esc(repeatLabel(x.repeat))}</span>` : ''}
  </div>`;
}
const checkBtn = (x) => `<button class="check ${x.done ? 'on' : ''}" data-a="toggle" data-v="${x.id}" aria-label="${esc((x.done ? t().uncheck : t().check) + ': ' + x.title)}"><span>${x.done ? I.check() : ''}</span></button>`;

// privat = private Listen beider + Familie; dienstlich = eigene dienstliche (auch „beide Listen“)
const urgMatch = (x) => S.urgFilter === 'privat' ? x.scope !== 'dienstlich'
  : S.urgFilter === 'dienstlich' ? x.owner === S.me.key && (x.scope === 'dienstlich' || x.also_other) : true;
function urgentCard() {
  const L = t();
  const open = sortTasks(S.tasks.filter((x) => !x.done && (x.scope !== 'dienstlich' || x.owner === S.me.key) && urgMatch(x))).slice(0, 4);
  const bar = (x) => {
    const subs = S.subs.filter((s) => s.task_id === x.id); if (!subs.length) return '';
    const pct = Math.round((subs.filter((s) => s.done).length / subs.length) * 100);
    return `<div class="progress mini-progress" role="img" aria-label="${pct} %"><div class="track"><div class="fill" style="width:${pct}%"></div></div><span class="small muted">${pct} %</span></div>`;
  };
  const items = open.length ? open.map((x) => `<div class="mini">${checkBtn(x)}<div class="body tasklink" data-a="opentask" data-v="${x.id}" role="button" tabindex="0" aria-label="${esc(L.openTask + ': ' + x.title)}"><div class="title">${esc(x.title)}</div>${chips(x, true)}${bar(x)}</div></div>`).join('')
    : `<div class="muted">${L.nothingUrgent}</div>`;
  const fbtn = (v, label) => `<button data-a="urgfilter" data-v="${v}" aria-pressed="${S.urgFilter === v}">${esc(label)}</button>`;
  const filter = `<div class="seg glass urgfilter" role="group" aria-label="${esc(L.showTasks)}">${fbtn('all', L.fAll)}${fbtn('privat', L.privat)}${fbtn('dienstlich', L.dienstlich)}</div>`;
  return `<section class="card tilt"><div class="chead"><h2>${L.urgentTitle}</h2><button class="link" data-a="tab" data-v="tasks">${L.allTasks}</button></div>${filter}<div class="urgent-list">${items}</div></section>`;
}

function viewTasks() {
  const L = t(), lists = listsFor();
  if (S.list !== ALL && !lists.some((l) => l.id === S.list)) S.list = ALL;
  const all = S.list === ALL, cur = lists.find((l) => l.id === S.list);
  const since = Date.now() - 7 * 864e5;
  const inCur = all ? visibleTasks() : S.tasks.filter((x) => inList(x, cur));
  const open = sortTasks(inCur.filter((x) => !x.done));
  const done = inCur.filter((x) => x.done && new Date(x.done_at).getTime() >= since).sort((a, b) => b.done_at.localeCompare(a.done_at));
  const chip = (id, label, color, n) => `<button class="fchip ${S.list === id ? 'on' : 'glass'}" data-a="list" data-v="${id}" ${S.list === id ? 'aria-current="true"' : ''}>${color ? `<span class="dot" style="background:${color}"></span>` : '<span class="dot dot-all"></span>'}<span>${esc(label)}</span><span class="n">${n}</span></button>`;
  const chipsRow = chip(ALL, L.allLists, null, visibleTasks().filter((x) => !x.done).length)
    + lists.map((l) => chip(l.id, listLabel(l), listColor(l), S.tasks.filter((x) => !x.done && inList(x, l)).length)).join('');
  const cards = open.length ? open.map((x) => taskCard(x, all)).join('') : `<div class="empty">${L.emptyList}</div>`;
  const doneHtml = done.length ? `<div class="donehead">${L.done}</div>${done.map((x) => `<div class="doneitem">${checkBtn(x)}<span>${esc(x.title)}</span>${all ? catTag(x) : ''}</div>`).join('')}` : '';
  return {
    // Listen-Auswahl im Kopfbereich (wie Rezepte/Einkauf/Wünsche beim Essen), Sortierung als schwebende Leiste darunter
    head: `<div class="hmain"><div><div class="hsub">${open.length} ${esc(L.openWord)}</div><h1>${esc(all ? L.tasks : listLabel(cur))}</h1></div></div>
      <div class="fchips hchips" role="group" aria-label="${esc(L.lists)}">${chipsRow}</div>`,
    lift: `<div class="toolbar tbar card"><div class="tools"><span class="small muted">${L.sortBy}</span>
        <div class="seg" role="group" aria-label="${L.sortBy}"><button data-a="sort" data-v="urg" aria-pressed="${S.sort === 'urg'}">${L.urgency}</button><button data-a="sort" data-v="dur" aria-pressed="${S.sort === 'dur'}">${L.duration}</button></div></div>
        <button class="primary" data-a="newtask">${I.plus}${L.newTask}</button>
      </div>`,
    body: `<section class="taskcol">
      ${cards}${doneHtml}
      <div class="small muted privacy">${L.privacy}</div>
    </section>`,
  };
}

function taskCard(x, withCat = false) {
  const subs = S.subs.filter((s) => s.task_id === x.id);
  const n = subs.filter((s) => s.done).length, pct = subs.length ? Math.round((n / subs.length) * 100) : 0;
  const canEdit = x.scope !== 'dienstlich' || x.owner === S.me.key;
  const subHtml = subs.length ? `<div class="subs"><div class="progress"><div class="track"><div class="fill" style="width:${pct}%"></div></div><b class="small">${pct} %</b></div>
    ${subs.map((s) => `<button class="sub ${s.done ? 'on' : ''}" data-a="subtoggle" data-v="${s.id}" aria-pressed="${s.done}"><i>${s.done ? I.check(14) : ''}</i><span>${esc(s.title)}</span></button>`).join('')}</div>` : '';
  const cat = withCat ? listsFor().find((k) => k.id === taskListId(x)) : null;
  return `<article class="card task tilt" data-task="${x.id}" ${withCat ? `style="--c:${listColor(cat || x)}"` : ''}><div class="head">${checkBtn(x)}<div class="body"><div class="title">${esc(x.title)}</div>${chips(x, false, withCat)}</div>
    ${canEdit ? `<div class="acts"><button class="iconbtn ghost" data-a="move" data-v="${x.id}" aria-label="${t().move}">${I.move}</button><button class="iconbtn ghost" data-a="edittask" data-v="${x.id}" aria-label="${t().edit}">${I.edit}</button></div>` : ''}</div>${subHtml}</article>`;
}

// Zeitspanne eines Termins, z. B. „14:15–16:35“ (ohne Dauer nur der Beginn)
const evSpan = (e) => (e.time && e.durationMin > 0 ? `${e.time}–${endTime(e.time, e.durationMin)}` : e.time);
function evLine(e) {
  if (e.task) return `<div class="we"><span class="d d-task" style="--c:${e.color}"></span><span class="tm small">${esc(t().taskWord)}</span><span class="wtask"><span>${esc(e.title)}</span><span class="tag cat" style="--c:${e.color}">${esc(e.catLabel)}</span></span></div>`;
  return `<div class="we ${canEditEv(e) ? 'evedit' : ''}" ${evAttrs(e)}><span class="d b-${esc(e.cal)}"></span><span class="tm">${e.bday ? `<span class="bdicon">${I.gift}</span>` : evSpan(e) || t().allDay}</span><span>${esc(e.title)}${e.work ? ` <span class="tag t-work">${t().work}</span>` : ''}</span></div>`;
}
// Essenszeile im Kalender: Bild (oder Symbol) + Gericht, ein Tipp öffnet „Was gibt es?“
function mealLine(d) {
  const m = mealText(mealOn(d));
  if (m?.main) return `<button class="wmeal" data-a="mealday" data-v="${d}">${m.image ? `<img src="${esc(m.image)}" alt="" loading="lazy">` : `<span class="wmi">${I.mealSmall}</span>`}<span class="wmt"><b>${esc(m.main)}</b>${m.sides ? ` <span class="muted">· ${esc(m.sides)}</span>` : ''}</span></button>`;
  return `<button class="wmeal empty-meal" data-a="mealday" data-v="${d}"><span class="wmi">${I.mealSmall}</span><span class="wmt muted">${esc(t().planMeal)}</span></button>`;
}
function markLine(mk) {
  return mk.names ? `<span class="wmark ${mk.cls}">${esc(mk.names)}</span>` : '';
}
function evList(evs) {
  return evs === null ? `<span class="small ${S.evError ? 'err' : 'muted'}">${S.evError ? t().eventsError : '…'}</span>`
    : evs.length ? evs.map(evLine).join('') : `<span class="small muted">${t().free}</span>`;
}
// Tagesmarkierungen (Schulferien, später Kita-Schließtage): keine Termine, nur Farbe an der Datumskachel
const marks = setupMarks();
const markName = (m) => m.name && !m.key ? m.name : (t().marks[m.key] || t().marks[m.kind] || m.name || '');
const markInfo = (d) => {
  const ms = marks.marksOn(d);
  return { cls: ms.map((m) => `mk mk-${m.kind}`).join(' '), names: [...new Set(ms.map(markName))].join(' · ') };
};
const monthStart = () => { const d = parse(today()); d.setDate(1); d.setMonth(d.getMonth() + S.monthOffset); return ymd(d); };
function monthGrid() {
  const first = monthStart(), p = parse(first);
  const last = ymd(new Date(p.getFullYear(), p.getMonth() + 1, 0, 12));
  const start = mondayOf(first), end = addDays(mondayOf(last), 6);
  return { first, start, end };
}
function viewCal() {
  const month = S.calView === 'month';
  const seg = `<div class="seg glass" role="group" aria-label="${t().view}"><button data-a="calview" data-v="week" aria-pressed="${!month}">${t().week}</button><button data-a="calview" data-v="month" aria-pressed="${month}">${t().month}</button></div>`;
  let title, body, unit;
  if (month) {
    const { first, start, end } = monthGrid(), mo = first.slice(0, 7);
    title = fmt(first, { month: 'long', year: 'numeric' });
    unit = 'month';
    const heads = [...Array(7)].map((_, i) => `<div class="mhead">${esc(fmt(addDays(start, i), { weekday: 'short' }).replace('.', '').slice(0, 2))}</div>`).join('');
    const cells = [];
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const evs = calEntriesOn(d), n = evs?.length || 0;
      const items = evs === null ? '' : evs.slice(0, 3).map((e) => `<div class="me ${e.task ? 'me-task' : ''} ${e.time ? 'me-timed' : ''}">${evDot(e)}<span class="mt">${e.time ? `<b>${evSpan(e)}</b>` : ''}${esc(e.title)}</span></div>`).join('')
        + (n > 3 ? `<div class="more">+${n - 3}</div>` : '');
      const meal = mealOn(d), mealName = meal ? mealText(meal)?.main : '';
      const dots = `<div class="mdots">${mealName ? '<span class="d d-meal"></span>' : ''}${(evs ?? []).slice(0, 4).map(evDot).join('')}</div>`;
      const mk = markInfo(d);
      const label = `${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${mk.names ? ' (' + mk.names + ')' : ''}: ${n ? n + ' ' + t().eventsWord : t().free}`;
      cells.push(`<button class="mday ${d.slice(0, 7) !== mo ? 'other' : ''} ${d === today() ? 'today' : ''} ${mk.cls}" data-a="calday" data-v="${d}" aria-label="${esc(label)}"${mk.names ? ` title="${esc(mk.names)}"` : ''}><span class="mnum">${parse(d).getDate()}</span><div class="mevs">${mealName ? `<div class="me me-meal">${I.mealSmall}<span class="mt">${esc(mealName)}</span></div>` : ''}${items}</div>${dots}</button>`);
    }
    const err = S.evError && [start, today(), end].some((d) => d >= start && d <= end && eventsOn(d) === null) ? `<div class="small err">${t().eventsError}</div>` : '';
    body = `${err}<div class="card month"><div class="mgrid">${heads}${cells.join('')}</div></div>`;
  } else {
    const start = addDays(mondayOf(today()), S.weekOffset * 7);
    const days = [...Array(7)].map((_, i) => addDays(start, i));
    // Tipp auf die Tageskachel: neuer Termin mit dem Datum dieses Tages
    body = `<div class="card wlist">${days.map((d) => { const mk = markInfo(d); return `<div class="wday"><button class="wlabel ${d === today() ? 'today' : ''} ${mk.cls}" data-a="evnew" data-v="${d}" aria-label="${esc(`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${mk.names ? ' (' + mk.names + ')' : ''}: ${t().addEvent}`)}" title="${esc(t().addEvent)}"><span>${esc(fmt(d, { weekday: 'short' }).replace('.', ''))}</span><b>${parse(d).getDate()}</b></button><div class="wevents">${markLine(mk)}${mealLine(d)}${evList(calEntriesOn(d))}</div></div>`; }).join('')}</div>`;
    const kw = (() => { const d = parse(start); d.setDate(d.getDate() + 3); const y = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - y) / 864e5 - 3 + ((y.getDay() + 6) % 7)) / 7); })();
    title = `${t().week} ${kw}`;
    unit = 'week';
  }
  return {
    head: `<div class="hmain cal"><div><div class="hsub">${esc(t().cal)}</div><h1>${esc(title)}</h1></div>
      <div class="nav"><button class="iconbtn glass" data-a="calnav" data-v="-1" aria-label="${month ? t().prevMonth : t().prevWeek}">${I.left}</button>
      <button class="iconbtn glass" data-a="calnav" data-v="1" aria-label="${month ? t().nextMonth : t().nextWeek}">${I.right}</button></div></div>
      <div class="hctl">${seg}<button class="secondary glass" data-a="calnav" data-v="0">${t().today}</button></div>`,
    lift: `<div class="row">
      <section class="grow week col">${body}</section>
      <section class="card side evside"><h2>${t().addEvent}</h2>${eventForm()}</section>
    </div>`,
    body: '',
  };
}
// Endzeit und Dauer eines Termins hängen zusammen: Ende = Uhrzeit + Dauer
const toMin = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const endTime = (start, dur) => { const m = (toMin(start) + dur) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
const endsNextDay = (start, dur) => !!start && toMin(start) + dur >= 1440;
const durLabel = (m) => { const L = t(); return m < 60 ? m + ' ' + L.min : m % 60 ? `${Math.floor(m / 60)} ${L.hours} ${m % 60} ${L.min}` : m / 60 + ' ' + L.hours; };
// Felder im Termin-Formular abgleichen: Neue Endzeit bestimmt die Dauer; neue Uhrzeit oder Dauer verschiebt das Ende
function syncEventTimes(form, changed) {
  const { time, end, durationMin } = form;
  if (changed === 'end' && time.value && end.value) {
    // Ende vor (oder gleich) der Uhrzeit heißt: am nächsten Tag
    const dur = (toMin(end.value) - toMin(time.value) + 1440) % 1440 || 1440;
    const opts = [...durationMin.options];
    opts.find((o) => 'custom' in o.dataset)?.remove();
    if (!opts.some((o) => Number(o.value) === dur && !('custom' in o.dataset))) {
      const o = new Option(durLabel(dur), dur); o.dataset.custom = '';
      durationMin.add(o, [...durationMin.options].find((x) => Number(x.value) > dur) || null);
    }
    durationMin.value = dur;
  } else if (changed !== 'end') end.value = time.value ? endTime(time.value, Number(durationMin.value)) : '';
  end.disabled = !time.value;
  form.querySelector('[data-nextday]').hidden = !endsNextDay(time.value, Number(durationMin.value));
}
function eventForm(date = today(), inDialog = false, ev = null) {
  const L = t(), cal = ev ? ev.cal : 'familie';
  // Dauer des Termins vorauswählen; ungewöhnliche Dauer als eigene Auswahl
  const durs = [30, 60, 90, 120, 180, 240], dur = ev?.durationMin || 60;
  if (!durs.includes(dur) && dur > 0) durs.push(dur), durs.sort((a, b) => a - b);
  const start = ev?.time ?? '';
  const cals = [['familie', L.family], [S.me.key, `${L.mine} (${S.me.name})`]];
  if (ev && cal !== 'familie' && cal !== S.me.key) cals.push([cal, memberName(cal)]);
  return `<form class="form" data-form="event" ${ev ? `data-id="${esc(ev.id)}" data-cal="${esc(ev.cal)}" data-days="${ev.allDay ? Math.round((parse(ev.end) - parse(ev.start)) / 864e5) : 1}"` : ''}>
    <label class="field">${L.fTitle}<input name="title" required maxlength="200" value="${esc(ev?.title ?? '')}"></label>
    <label class="field">${L.fDate}<input type="date" name="date" required value="${date}"></label>
    <div class="cols pair"><label class="field">${L.fStart}<input type="time" name="time" value="${esc(start)}"></label><label class="field">${L.fEnd}<input type="time" name="end" value="${start ? endTime(start, dur) : ''}" ${start ? '' : 'disabled'}></label></div>
    <div class="small muted" data-nextday ${endsNextDay(start, dur) ? '' : 'hidden'}>${L.endsNextDay}</div>
    <div class="cols"><label class="field">${L.fDuration}<select name="durationMin">${durs.map((m) => `<option value="${m}" ${m === dur ? 'selected' : ''}>${durLabel(m)}</option>`).join('')}</select></label>
    <label class="field">${L.fCal}<select name="cal" ${ev?.recurring ? 'disabled' : ''}>${cals.map(([k, n]) => `<option value="${esc(k)}" ${k === cal ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
    <label class="checkline"><input type="checkbox" name="work" ${ev?.work ? 'checked' : ''}>${L.work}</label>
    <div class="small muted">${L.allDayHint}</div>
    ${ev?.recurring ? `<div class="small muted">${L.recurringNote}</div>` : ''}
    ${inDialog ? `<div class="btnrow">${ev ? `<button type="button" class="danger left" data-a="evdel" data-v="${esc(evKey(ev))}">${L.delete}</button>` : ''}<button type="button" class="secondary" data-a="closedlg">${L.cancel}</button><button class="primary" type="submit">${L.save}</button></div>` : `<button class="primary" type="submit">${L.save}</button>`}
    <div class="small muted">${L.syncNote}</div>
  </form>`;
}

// ---------- Rendern ----------
function render() {
  document.documentElement.lang = S.lang;
  if (!configured) { $app.innerHTML = `<div class="login"><div class="card"><div class="brand-name">Alden<span>IOs</span></div><p>${t().notConfigured}</p></div></div>`; return; }
  if (!S.session && S.stale && storedUid()) { // angemeldet, aber noch nie geladen und kein Netz
    $app.innerHTML = `<div class="login"><div class="card"><img class="logo" src="icons/icon-192.png" alt=""><div class="brand-name">Alden<span>IOs</span></div><p>${t().offlineFirst}</p></div></div>`; return;
  }
  if (!S.session) {
    $app.innerHTML = `<div class="login"><div class="card"><img class="logo" src="icons/icon-192.png" alt=""><div class="brand-name">Alden<span>IOs</span></div><p class="muted">${t().loginHint}</p><button class="primary" data-a="login" style="width:100%">${t().login}</button>
      <div class="seg" role="group" aria-label="Sprache / Språk"><button data-a="lang" data-v="de" aria-pressed="${S.lang === 'de'}">DE</button><button data-a="lang" data-v="sv" aria-pressed="${S.lang === 'sv'}">SV</button></div></div></div>`;
    return;
  }
  if (!S.me) { $app.innerHTML = `<div class="login"><div class="card"><div class="brand-name">Alden<span>IOs</span></div><p>${t().noAccess}</p><button class="secondary" data-a="logout">${t().logout}</button></div></div>`; return; }
  const v = S.tab === 'tasks' ? viewTasks() : S.tab === 'cal' ? viewCal() : S.tab === 'food' ? (S.food.sub === 'recipes' ? food.viewFood() : shop.view()) : viewHeute();
  const y = window.scrollY, daysX = $app.querySelector('.days')?.scrollLeft;
  $app.innerHTML = `<header class="hero"><div class="hin">${topbar()}${v.head}</div></header>
    <main class="wrap"><div class="lift">${v.lift}</div>${statusBar()}${noticeBar()}${S.tab === 'heute' ? pushAskCard() : ''}${v.body}</main>${dock()}`;
  window.scrollTo(0, y);
  if (S.tab === 'heute') { if (daysX === undefined) showDay(); else $app.querySelector('.days').scrollLeft = daysX; }
  saveSoon();
}
// Tagesleiste nur so weit schieben, dass die gewählte Tageskarte ganz zu sehen ist
function showDay(behavior = 'instant') {
  const box = $app.querySelector('.days'), card = box?.querySelector('.dcard.on'); if (!card) return;
  const b = box.getBoundingClientRect(), c = card.getBoundingClientRect();
  const dx = c.left < b.left ? c.left - b.left - 2 : c.right > b.right ? c.right - b.right + 2 : 0;
  if (dx) box.scrollBy({ left: dx, behavior });
}

// ---------- Aktionen ----------
const A = {
  login: () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href.split('#')[0] } }),
  logout: async () => {
    leaving = true; // ab jetzt nichts mehr speichern
    const within = (p) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]);
    await forget();
    if (online()) { await within(disablePush()); await within(sb.auth.signOut()); }
    else if (pushSupported()) await within(pushSub().then((s) => s?.unsubscribe()));
    // Ohne Netz oder bei Fehlern lässt supabase-js die Anmeldung stehen: auf diesem Gerät trotzdem abmelden
    localStorage.removeItem('push'); localStorage.removeItem(AUTH_KEY);
    location.reload();
  },
  account: () => openDialog(`<h2>${esc(S.me.name)}</h2><p class="muted small">${esc(S.session.user.email)}</p>${pushSection()}<div class="btnrow"><button class="secondary" data-a="closedlg">${t().close}</button><button class="danger" data-a="logout">${t().logout}</button></div>`),
  lang: (v) => { S.lang = v; localStorage.setItem('lang', v); render(); },
  tab: async (v) => { const changed = S.tab !== v; S.tab = v; sessionStorage.setItem('tab', v); syncBack(); render(); if (changed) window.scrollTo(0, 0); if (v === 'cal') { await loadCal(); render(); } if (v === 'food') { await loadFoodTab(); render(); } },
  add: () => (S.tab === 'tasks' ? taskDialog(null) : S.tab === 'cal' ? A.evnew() : S.tab === 'food' ? (S.food.sub === 'recipes' ? food.addFood() : shop.focusAdd()) : openDialog(`<h2>${t().addWhat}</h2><div class="choice"><button class="primary" data-a="newtask">${I.tabTasks}${t().newTask}</button><button class="primary" data-a="evnew">${I.tabCal}${t().addEvent}</button></div><div class="btnrow"><button class="secondary" data-a="closedlg">${t().cancel}</button></div>`)),
  day: (v) => { S.day = Math.max(0, Math.min(6, Number(v))); render(); showDay('smooth'); },
  calnav: async (v) => {
    const k = S.calView === 'month' ? 'monthOffset' : 'weekOffset';
    S[k] = Number(v) === 0 ? 0 : S[k] + Number(v); render(); await loadCal(); render();
  },
  calview: async (v) => {
    if (v === S.calView) return;
    // beim Umschalten den sichtbaren Zeitraum mitnehmen
    if (v === 'month') { const d = parse(addDays(mondayOf(today()), S.weekOffset * 7)), n = parse(today()); S.monthOffset = (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); }
    else { const f = monthStart(), ws = S.monthOffset === 0 ? mondayOf(today()) : mondayOf(f); S.weekOffset = Math.round((parse(ws) - parse(mondayOf(today()))) / (7 * 864e5)); }
    S.calView = v; localStorage.setItem('calView', v); render(); await loadCal(); render();
  },
  calday: (d) => openDialog(`<h2>${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2><div class="week"><div class="wevents">${markLine(markInfo(d))}${mealLine(d)}${evList(calEntriesOn(d))}</div></div>
    <div class="btnrow"><button class="secondary" data-a="closedlg">${t().close}</button><button class="primary" data-a="caladd" data-v="${d}">${t().addEvent}</button></div>`),
  // Schmaler Bildschirm: Formular als Fenster; breit: Formular in der Seitenspalte
  caladd: (d) => {
    const f = document.querySelector('.evside form[data-form="event"]');
    if (!f || !f.offsetParent) return A.evnew(d);
    $dlg.close(); f.date.value = d; f.title.focus(); f.scrollIntoView({ behavior: 'smooth', block: 'center' });
  },
  evnew: (d) => openDialog(`<h2>${t().addEvent}</h2>${eventForm(d || today(), true)}`),
  evedit: (key) => { const e = findEv(key); if (!e) return; openDialog(`<h2>${t().editEvent}</h2>${eventForm(e.allDay ? e.start : e.date, true, e)}`); },
  evdel: async (key, el) => {
    const e = findEv(key); if (!e) return;
    if (!confirmStep(key)) { el.textContent = t().deleteConfirm; return; }
    el.disabled = true;
    try {
      await fnFetch('calendar', { cal: e.cal, id: e.id }, { method: 'DELETE' });
      $dlg.close(); toast(t().eventDeleted); await reloadEvents();
    } catch (err) { el.disabled = false; fail(err); }
  },
  list: (v) => { S.list = v; sessionStorage.setItem('list', v); render(); },
  sort: (v) => { S.sort = v; localStorage.setItem('sort', v); render(); },
  urgfilter: (v) => { S.urgFilter = v; localStorage.setItem('urgFilter', v); render(); },
  toggle: (id) => toggleTask(id),
  // Von „Heute“ zur Aufgabe im Tab „Aufgaben“: „Alle Aufgaben“ zeigen, hinscrollen und kurz hervorheben
  opentask: async (id) => {
    S.list = ALL; sessionStorage.setItem('list', ALL);
    await A.tab('tasks');
    const card = document.querySelector(`[data-task="${CSS.escape(id)}"]`); if (!card) return;
    card.scrollIntoView({ block: 'start' }); card.classList.add('flash');
  },
  subtoggle: async (id) => {
    const s = S.subs.find((x) => x.id === id); if (!s) return;
    s.done = !s.done; render();
    const { error } = await sb.from('subtasks').update({ done: s.done }).eq('id', id);
    if (error) { s.done = !s.done; render(); fail(error); }
  },
  newtask: () => taskDialog(null),
  edittask: (id) => taskDialog(S.tasks.find((x) => x.id === id)),
  move: (id) => moveDialog(S.tasks.find((x) => x.id === id)),
  forecast: () => forecastDialog(),
  wxdays: (v) => {
    S.wxDays = Number(v); localStorage.setItem('wxDays', v); forecastDialog();
    $dlg.querySelector(`[data-a=wxdays][data-v="${v}"]`)?.focus();
  },
  place: (v) => { placeFromForecast = v === 'forecast'; placeDialog(); },
  badd: () => birthdayDialog(),
  bdel: (id) => { const b = S.birthdays.find((x) => x.id === id); if (!b) return; openDialog(`<h2>${esc(b.name)}</h2><p>${esc(t().deleteConfirm)}</p><div class="btnrow"><button class="secondary" data-a="closedlg">${t().cancel}</button><button class="danger" data-a="bdelok" data-v="${id}">${t().delete}</button></div>`); },
  bdelok: async (id) => { $dlg.close(); const { error } = await sb.from('birthdays').delete().eq('id', id); if (error) return fail(error); await loadBirthdays(); render(); },
  closedlg: () => $dlg.close(),
  noticeread: (v) => markRead(v === 'all' ? S.notices.map((n) => n.id) : [v]),
  // Hinweis antippen: Tag im Kalender zeigen und Hinweis als gelesen markieren
  noticeopen: (v) => { const n = S.notices.find((x) => x.id === v); if (!n) return; const d = noticeDate(n); markRead([v]); A.calday(d); },
  pushon: async (_, el) => {
    if (el) el.disabled = true;
    try { await enablePush(); } catch (e) { fail(e); }
    if ($dlg.open) A.account(); else render();
  },
  pushoff: async () => { try { await disablePush(); } catch (e) { fail(e); } A.account(); },
  pushlater: () => { localStorage.setItem('push', 'later'); render(); },
  pushtest: async (_, el) => {
    el.disabled = true;
    try { const r = await fnFetch('notify', null, { method: 'POST', body: JSON.stringify({ action: 'test' }) }); toast(r.sent ? t().pushSent : t().pushNone); } catch (e) { fail(e); }
    el.disabled = false;
  },
  reptoggle: (_, el) => { // Wiederholung erst auf Wunsch einblenden
    const f = el.closest('form'), on = f.rep.value !== '1';
    f.rep.value = on ? '1' : '';
    f.querySelector('.repbox').hidden = !on;
    const b = f.querySelector('.repbtn'); b.hidden = on; b.setAttribute('aria-expanded', String(on));
    if (on) f.rmode.focus(); else b.focus();
  },
  deltask: async (id) => { if (!confirmStep(id)) return; $dlg.close(); const { error } = await sb.from('tasks').delete().eq('id', id); if (error) return fail(error); await loadTasks(); render(); },
  movequick: (v, el) => { const f = el.closest('form'); f.due.value = v; },
  // Ort wählen (aus der Liste oder aus der Suche); ein neuer Ort kommt dabei in die Ortsliste
  pickplace: async (v) => {
    const loc = JSON.parse(v); $dlg.close(); S.location = loc;
    const saves = [sb.from('settings').upsert({ key: 'weather_location', value: loc })];
    if (!S.places.some((p) => samePlace(p, loc))) { S.places = [...S.places, loc]; saves.push(savePlaces()); }
    for (const { error } of await Promise.all(saves)) if (error) fail(error);
    await loadWeather(); render();
    if (placeFromForecast && !$dlg.open) forecastDialog();
  },
  placedel: async (v) => {
    const loc = JSON.parse(v), before = S.places;
    S.places = S.places.filter((p) => !samePlace(p, loc)); placeDialog();
    const { error } = await savePlaces(); if (error) { S.places = before; placeDialog(); fail(error); }
  },
};
let pendingDelete = null;
// Formulare, die andere Module (z. B. food.js) anmelden: data-form="<name>" → Funktion(form)
const FORMS = {};
const ctx = { S, sb, A, FORMS, I, esc, t, openDialog, render, fail, toast, today, fmt, addDays, imageUrls, imgUrl, fnFetch, loadMeals, mealOn, memberName, $dlg, online, loadFail };
const food = setupFood(ctx);
const shop = setupShop(ctx, food);
// Reiter Essen: was gerade gebraucht wird, nachladen (Rezepte braucht auch der Wunsch → Kalender)
async function loadFoodTab(all = false) {
  const needShop = all || S.food.sub !== 'recipes';
  await Promise.all([S.food.fresh ? null : food.loadFood(), S.shop.fresh || !needShop ? null : steady(shop.loadShop)]);
  return S.food.fresh && (S.shop.fresh || !needShop);
}
ctx.onFoodSub = async () => { await loadFoodTab(); render(); };

function confirmStep(id) {
  if (pendingDelete === id) { pendingDelete = null; return true; }
  pendingDelete = id; const b = $dlg.querySelector('[data-a="deltask"]'); if (b) b.textContent = t().deleteConfirm; return false;
}
async function reloadEvents() { expireEvents(); await Promise.all([loadCal(), loadEvents(today(), addDays(today(), 6))]); render(); }
async function loadCal() {
  if (!online()) { S.evError = true; return false; }
  let s, e;
  if (S.calView === 'month') ({ start: s, end: e } = monthGrid());
  else { s = addDays(mondayOf(today()), S.weekOffset * 7); e = addDays(s, 6); }
  const [ev, me] = await Promise.all([loadEvents(s, e), loadMeals(s, e), marks.loadMarks(s, e).catch(() => false)]);
  if (!(ev && me)) S.stale ??= netFailed ? 'offline' : 'error';
  return ev && me;
}

async function toggleTask(id) {
  const x = S.tasks.find((k) => k.id === id); if (!x) return;
  const done = !x.done, before = { done: x.done, done_at: x.done_at };
  try {
    if (done && x.repeat) {
      const d0 = today(), r = x.repeat;
      let next;
      if (r.mode === 'after') next = addInterval(d0, r.every, r.unit);
      else { next = addInterval(x.due || d0, r.every, r.unit); while (next < d0) next = addInterval(next, r.every, r.unit); }
      const { id: _i, created_at, updated_at, done_at, ...copy } = x;
      const { data: nt, error } = await sb.from('tasks').insert({ ...copy, due: next, done: false, created_by: S.me.key }).select().single();
      if (error) throw error;
      const subs = S.subs.filter((s) => s.task_id === id);
      if (subs.length) { const { error: e2 } = await sb.from('subtasks').insert(subs.map((s) => ({ task_id: nt.id, title: s.title, position: s.position }))); if (e2) throw e2; }
    }
    x.done = done; x.done_at = done ? new Date().toISOString() : null; render();
    const { error } = await sb.from('tasks').update({ done, done_at: x.done_at }).eq('id', id);
    if (error) throw error;
    if (done && x.repeat) await loadTasks();
    render();
  } catch (e) { Object.assign(x, before); render(); fail(e); await loadTasks(); render(); }
}

// ---------- Dialoge ----------
function openDialog(html) { $dlg.innerHTML = html; pendingDelete = null; if (!$dlg.open) $dlg.showModal(); syncBack(); const f = $dlg.querySelector('input:not([type=hidden]),select'); if (f) f.focus(); }

function listOptions(sel, onlyEditable = true) {
  return listsFor().filter((l) => !onlyEditable || l.scope !== 'dienstlich' || l.owner === S.me.key)
    .map((l) => `<option value="${l.id}" ${l.id === sel ? 'selected' : ''}>${esc(listLabel(l))}</option>`).join('');
}
function taskListId(x) { return x.scope === 'familie' ? 'familie' : `${x.owner}:${x.scope}`; }

function taskDialog(x) {
  const L = t(), r = x?.repeat;
  const subs = x ? S.subs.filter((s) => s.task_id === x.id).map((s) => s.title).join('\n') : '';
  openDialog(`<h2>${x ? L.edit : L.newTask}</h2>
  <form class="form" data-form="task" data-id="${x?.id ?? ''}">
    <label class="field">${L.fTitle}<input name="title" required maxlength="200" value="${esc(x?.title ?? '')}"></label>
    <label class="field">${L.fList}<select name="list">${listOptions(x ? taskListId(x) : S.list)}</select></label>
    <div class="cols">
      <label class="field">${L.fUrgency}<select name="urgency">${[3, 2, 1].map((u) => `<option value="${u}" ${(x?.urgency ?? 2) === u ? 'selected' : ''}>${L.urg[u]}</option>`).join('')}</select></label>
      <label class="field">${L.duration}<select name="duration">${[1, 2, 3].map((u) => `<option value="${u}" ${(x?.duration ?? 1) === u ? 'selected' : ''}>${L.dur[u]}</option>`).join('')}</select></label>
    </div>
    <label class="field">${L.fDue}<input type="date" name="due" value="${x?.due ?? ''}"></label>
    <label class="checkline"><input type="checkbox" name="also_other" ${x?.also_other ? 'checked' : ''}>${L.fBoth}</label>
    <input type="hidden" name="rep" value="${r ? '1' : ''}">
    <button type="button" class="secondary repbtn" data-a="reptoggle" aria-expanded="${r ? 'true' : 'false'}" ${r ? 'hidden' : ''}>↻ ${L.fRepeat}</button>
    <fieldset class="repbox" ${r ? '' : 'hidden'}>
      <div class="rephead"><span class="label">↻ ${L.fRepeat}</span><button type="button" class="linkbtn" data-a="reptoggle">${L.rRemove}</button></div>
      <label class="field">${L.rMode}<select name="rmode"><option value="fixed" ${r?.mode !== 'after' ? 'selected' : ''}>${L.rFixed}</option><option value="after" ${r?.mode === 'after' ? 'selected' : ''}>${L.rAfter}</option></select></label>
      <div class="cols repevery">
        <label class="field">${L.every}<input type="number" name="every" min="1" max="99" value="${r?.every ?? 1}"></label>
        <label class="field">&nbsp;<select name="unit">${['day', 'week', 'month', 'year'].map((u) => `<option value="${u}" ${(r?.unit ?? 'week') === u ? 'selected' : ''}>${L.unit[u]}</option>`).join('')}</select></label>
      </div>
      <div class="small muted">${L.repeatFixedHint}</div>
    </fieldset>
    <label class="field">${L.fSubs}<textarea name="subs">${esc(subs)}</textarea></label>
    <div class="btnrow">${x ? `<button type="button" class="danger left" data-a="deltask" data-v="${x.id}">${L.delete}</button>` : ''}<button type="button" class="secondary" data-a="closedlg">${L.cancel}</button><button class="primary" type="submit">${L.save}</button></div>
  </form>`);
}

async function saveTask(form) {
  const fd = new FormData(form), id = form.dataset.id || null;
  const l = listsFor().find((k) => k.id === fd.get('list'));
  let scope = l.scope, also = fd.get('also_other') === 'on' && l.scope !== 'familie' && l.owner === S.me.key;
  if (also) scope = 'privat'; // "beide Listen" wird als privat + Markierung gespeichert
  const rmode = fd.get('rep') === '1' ? fd.get('rmode') : '';
  const row = {
    title: String(fd.get('title')).trim(), owner: l.owner, scope, also_other: also,
    urgency: Number(fd.get('urgency')), duration: Number(fd.get('duration')), due: fd.get('due') || null,
    repeat: rmode ? { mode: rmode, every: Math.max(1, Number(fd.get('every')) || 1), unit: fd.get('unit') } : null,
  };
  if (row.repeat && row.repeat.mode === 'fixed' && !row.due) row.due = today();
  const lines = String(fd.get('subs') || '').split('\n').map((s) => s.trim()).filter(Boolean);
  let taskId = id;
  if (id) { const { error } = await sb.from('tasks').update(row).eq('id', id); if (error) throw error; }
  else { const { data, error } = await sb.from('tasks').insert({ ...row, created_by: S.me.key }).select().single(); if (error) throw error; taskId = data.id; }
  // Unterpunkte abgleichen: gleiche Titel behalten ihren Haken
  const old = S.subs.filter((s) => s.task_id === taskId);
  const keep = [], used = new Set();
  lines.forEach((title, i) => { const m = old.find((s) => s.title === title && !used.has(s.id)); if (m) { used.add(m.id); keep.push({ id: m.id, position: i }); } else keep.push({ title, position: i }); });
  const del = old.filter((s) => !used.has(s.id)).map((s) => s.id);
  if (del.length) { const { error } = await sb.from('subtasks').delete().in('id', del); if (error) throw error; }
  for (const k of keep) {
    const { error } = k.id ? await sb.from('subtasks').update({ position: k.position }).eq('id', k.id) : await sb.from('subtasks').insert({ task_id: taskId, title: k.title, position: k.position });
    if (error) throw error;
  }
}

function moveDialog(x) {
  if (!x) return;
  const L = t(), d0 = today();
  openDialog(`<h2>${L.moveTitle}</h2><p class="muted" style="margin-top:-6px">${esc(x.title)}</p>
  <form class="form" data-form="move" data-id="${x.id}">
    <div class="field">${L.moveDay}<div class="quick">
      <button type="button" data-a="movequick" data-v="${d0}">${L.today}</button>
      <button type="button" data-a="movequick" data-v="${addDays(d0, 1)}">${L.tomorrow}</button>
      <button type="button" data-a="movequick" data-v="${addDays(mondayOf(d0), 7)}">${L.nextWeekBtn}</button>
      <button type="button" data-a="movequick" data-v="">${L.noDate}</button></div>
      <input type="date" name="due" value="${x.due ?? ''}"></div>
    <label class="field">${L.moveList}<select name="list">${listOptions(taskListId(x))}</select></label>
    <div class="btnrow"><button type="button" class="secondary" data-a="closedlg">${L.cancel}</button><button class="primary" type="submit">${L.save}</button></div>
  </form>`);
}
async function saveMove(form) {
  const x = S.tasks.find((k) => k.id === form.dataset.id), fd = new FormData(form);
  const l = listsFor().find((k) => k.id === fd.get('list'));
  const changed = taskListId(x) !== l.id;
  const row = { due: fd.get('due') || null };
  if (changed) { row.owner = l.owner; row.scope = l.scope; row.also_other = l.owner === x.owner && l.scope !== 'familie' ? x.also_other : false; }
  const { error } = await sb.from('tasks').update(row).eq('id', x.id);
  if (error) throw error;
}

// Vorschau für die nächsten Tage (ab morgen), Anzahl wählbar
function forecastDialog() {
  const L = t(), D = S.weather?.daily, sv = S.lang === 'sv' ? 1 : 0;
  const rows = !D ? '' : D.time.map((d, i) => ({ d, i })).filter(({ d, i }) => d > today() && D.temperature_2m_max[i] != null).slice(0, S.wxDays).map(({ d, i }) => {
    const code = D.weather_code[i], rain = D.precipitation_probability_max[i];
    return `<li class="fday"><div><b class="wdl">${esc(fmt(d, { weekday: 'long' }))}</b><b class="wds" aria-hidden="true">${esc(fmt(d, { weekday: 'short' }).replace('.', ''))}</b><div class="small muted">${esc(fmt(d, { day: 'numeric', month: 'short' }))}</div></div>
      <span class="w-${wKind(code)}">${wIcon(code, 30)}</span>
      <div class="small"><div>${esc((WEATHER[code] || ['–', '–'])[sv])}</div>${rain == null ? '' : `<div class="muted frain" role="img" aria-label="${L.rain}: ${rain} %" title="${L.rain}">${I.drop}${rain} %</div>`}</div>
      <div class="ftemp"><b>${Math.round(D.temperature_2m_max[i])}°</b> <span class="muted">/ ${Math.round(D.temperature_2m_min[i])}°</span></div></li>`;
  }).join('');
  openDialog(`<h2>${L.forecast}</h2>
    <div class="fplace small muted">${esc(S.location.name)} · <button type="button" class="linkbtn" data-a="place" data-v="forecast">${L.changePlace}</button></div>
    <div class="label" id="wxdays-label">${L.forecastDays}</div>
    <div class="seg wxdays" role="group" aria-labelledby="wxdays-label">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<button type="button" data-a="wxdays" data-v="${n}" aria-pressed="${n === S.wxDays}">${n}</button>`).join('')}</div>
    ${rows ? `<ul class="fdays">${rows}</ul>` : `<div class="err fdays">${L.weatherError}</div>`}
    <div class="btnrow"><button type="button" class="secondary" data-a="closedlg">${L.close}</button></div>`);
}

let placeFromForecast = false; // Nach der Ortswahl zurück zur Vorschau, wenn sie von dort kam
const samePlace = (a, b) => a.name === b.name && Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;
const savePlaces = () => sb.from('settings').upsert({ key: 'weather_places', value: S.places });
function placeDialog(results) {
  const L = t();
  const list = S.places.map((p) => {
    const v = esc(JSON.stringify(p)), on = samePlace(p, S.location);
    return `<span class="place ${on ? 'on' : ''}"><button type="button" class="pname" data-a="pickplace" data-v="${v}" ${on ? 'aria-current="true"' : ''}>${esc(p.name)}</button><button type="button" class="pdel" data-a="placedel" data-v="${v}" aria-label="${esc(p.name)} · ${esc(L.delete)}">×</button></span>`;
  }).join('');
  openDialog(`<h2>${L.place}</h2><form class="form" data-form="place">
    <div class="field">${L.myPlaces}<div class="places">${list || `<span class="muted small">${esc(L.noPlaces)}</span>`}</div></div>
    <label class="field">${L.newPlace}<input name="q" placeholder="${esc(L.placeHint)}" required></label>
    <div class="btnrow"><button type="button" class="secondary" data-a="closedlg">${L.cancel}</button><button class="primary" type="submit">${L.search}</button></div>
    ${results ? `<div class="quick" style="flex-direction:column">${results.length ? results.map((r) => `<button type="button" data-a="pickplace" data-v="${esc(JSON.stringify({ name: r.name, lat: r.latitude, lon: r.longitude }))}" style="text-align:left;height:auto;min-height:44px;padding:8px 12px">${esc(r.name)}<span class="small muted"> · ${esc([r.admin1, r.country].filter(Boolean).join(', '))}</span></button>`).join('') : '<span class="muted">–</span>'}</div>` : ''}
  </form>`);
}

function birthdayDialog() {
  const L = t();
  openDialog(`<h2>${L.addBirthday}</h2><form class="form" data-form="birthday">
    <label class="field">${L.bName}<input name="name" required maxlength="80"></label>
    <div class="cols"><label class="field">${L.bDate}<input type="date" name="date" required></label><label class="field">${L.bYear}<input type="number" name="year" min="1900" max="2100"></label></div>
    <div class="btnrow"><button type="button" class="secondary" data-a="closedlg">${L.cancel}</button><button class="primary" type="submit">${L.save}</button></div>
  </form>`);
}

// ---------- Ereignisse ----------
// Diese Aktionen ändern etwas und brauchen Netz; ohne Netz gibt es sofort einen Hinweis statt eines Häkchens, das wieder verschwindet
const NEEDS_NET = new Set(['login', 'toggle', 'subtoggle', 'evdel', 'deltask', 'bdelok', 'noticeread', 'pushon', 'pushoff', 'pushtest', 'pickplace', 'placedel',
  'psave', 'pclear', 'rdel', 'stoggle', 'sdel', 'sclear', 'sday', 'srefresh', 'spantryshop', 'sunpantry', 'wshop', 'wdel']);
const LOCAL_FORMS = new Set(['rplan', 'wishday']); // öffnen nur das nächste Fenster
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]'); if (!el || el.disabled) return;
  const fn = A[el.dataset.a]; if (!fn) return;
  ev.preventDefault();
  if (!online() && NEEDS_NET.has(el.dataset.a)) return toast(t().offline);
  Promise.resolve(fn(el.dataset.v, el)).catch(fail);
});
document.addEventListener('input', (ev) => {
  const form = ev.target.closest('form[data-form=event]');
  if (form && ['time', 'end', 'durationMin'].includes(ev.target.name)) syncEventTimes(form, ev.target.name);
});
// Geleerte Endzeit beim Verlassen des Feldes wieder aus der Dauer füllen
document.addEventListener('focusout', (ev) => {
  if (ev.target.name === 'end' && !ev.target.value && ev.target.closest('form[data-form=event]')) syncEventTimes(ev.target.form, 'durationMin');
});
document.addEventListener('submit', async (ev) => {
  const form = ev.target.closest('form[data-form]'); if (!form) return;
  ev.preventDefault();
  if (!online() && !LOCAL_FORMS.has(form.dataset.form)) return toast(t().offline);
  const btn = form.querySelector('[type=submit]'); if (btn) btn.disabled = true;
  try {
    const kind = form.dataset.form;
    if (FORMS[kind]) { await FORMS[kind](form); }
    else if (kind === 'task') { await saveTask(form); $dlg.close(); await loadTasks(); toast(t().saved); }
    else if (kind === 'move') { await saveMove(form); $dlg.close(); await loadTasks(); toast(t().saved); }
    else if (kind === 'event') {
      const fd = new FormData(form), id = form.dataset.id || null;
      const cal = form.cal.disabled ? form.dataset.cal : fd.get('cal');
      const body = { title: fd.get('title'), date: fd.get('date'), time: fd.get('time') || null, durationMin: Number(fd.get('durationMin')), cal: cal === 'familie' ? 'familie' : cal, work: fd.get('work') === 'on', allDay: !fd.get('time'), days: Number(form.dataset.days) || 1 };
      if (id) await fnFetch('calendar', null, { method: 'PATCH', body: JSON.stringify({ ...body, id, fromCal: form.dataset.cal }) });
      else await fnFetch('calendar', null, { method: 'POST', body: JSON.stringify(body) });
      toast(id ? t().saved : t().eventSaved); if (!id) form.reset();
      if ($dlg.contains(form)) $dlg.close();
      await reloadEvents();
    } else if (kind === 'place') {
      const q = new FormData(form).get('q');
      const j = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=${S.lang}&name=${encodeURIComponent(q)}`)).json();
      placeDialog(j.results || []); return;
    } else if (kind === 'birthday') {
      const fd = new FormData(form), [, m, d] = String(fd.get('date')).split('-').map(Number);
      const { error } = await sb.from('birthdays').insert({ name: String(fd.get('name')).trim(), month: m, day: d, year: Number(fd.get('year')) || null });
      if (error) throw error; $dlg.close(); await loadBirthdays();
    }
    render();
  } catch (e) { fail(e); } finally { if (btn) btn.disabled = false; }
});
// ---------- Zurück-Geste / Zurück-Taste ----------
// Zurück schließt erst ein offenes Fenster, führt dann zu „Heute“ und beendet die App erst von dort.
// Dafür liegt im Verlauf je ein Eintrag für „nicht auf Heute“ und für „Fenster offen“ (history.state.depth = 0–2).
let backReady = false, backBusy = false;
const backWant = () => (S.tab !== 'heute' ? 1 : 0) + ($dlg.open ? 1 : 0);
const backDepth = () => history.state?.depth ?? 0;
function syncBack() {
  if (!backReady || backBusy) return;
  const want = backWant();
  for (let d = backDepth() + 1; d <= want; d++) history.pushState({ depth: d }, '');
  // Selbst ausgelöstes Zurück (z. B. Fenster per Knopf geschlossen): kommt verzögert als popstate an
  if (backDepth() > want) { backBusy = true; history.go(want - backDepth()); }
}
function initBack() {
  if (backReady) return;
  backReady = true; history.scrollRestoration = 'manual';
  window.addEventListener('popstate', () => {
    if (backBusy) backBusy = false;
    else {
      if ($dlg.open && backDepth() < backWant()) $dlg.close();
      if (S.tab !== 'heute' && backDepth() < backWant()) A.tab('heute');
    }
    syncBack();
  });
  $dlg.addEventListener('close', syncBack);
  syncBack();
}
// Karten mit role="button" (z. B. „Essen heute“) auch per Tastatur öffnen
document.addEventListener('keydown', (ev) => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('[role=button][data-a]')) { ev.preventDefault(); ev.target.click(); }
});
// Wischen im Tagesbereich
let touchX = null;
document.addEventListener('touchstart', (e) => { touchX = e.target.closest('#daypanel') ? e.touches[0].clientX : null; }, { passive: true });
document.addEventListener('touchend', (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX; touchX = null;
  if (Math.abs(dx) > 60) A.day(S.day + (dx < 0 ? 1 : -1));
}, { passive: true });
setInterval(() => { if (S.me && S.tab === 'heute' && !$dlg.open && !document.hidden && document.activeElement === document.body) render(); }, 60e3);
// Auffrischen: beim Zurückkehren zur App, sobald wieder Netz da ist und bei wackligem Netz alle 30 s
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveNow();
  else if (storedUid() && (S.stale || Date.now() - lastLoad > 5 * 60e3)) refresh();
});
window.addEventListener('online', () => { if (!storedUid()) return; if (refreshing) refreshAgain = true; refresh(); });
window.addEventListener('offline', () => { if (S.me) { S.stale = 'offline'; renderBg(); } });
setInterval(() => { if (S.stale === 'offline' && online() && !document.hidden && storedUid()) refresh(); }, 30e3);
// Bilder, die es ohne Netz nicht gibt, ausblenden statt als kaputtes Symbol zeigen
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);

// ---------- Start ----------
// Über "Teilen → AldenIOs" am Handy geöffnet? Dann steht der Link in ?url= oder im Text.
const shared = (() => {
  const p = new URLSearchParams(location.search);
  const raw = [p.get('url'), p.get('text'), p.get('title')].filter(Boolean).join(' ');
  if (!raw) return null;
  history.replaceState(null, '', location.pathname + location.hash);
  return raw.match(/https?:\/\/\S+/)?.[0] ?? null;
})();
if (shared) sessionStorage.setItem('tab', 'food');

// Angemeldete Person übernehmen; beim ersten Mal auch Sprache, Liste und Zurück-Taste einrichten
function setMe(me) {
  const first = !S.me; S.me = me;
  if (!first) return;
  if (!localStorage.getItem('lang')) S.lang = me.lang || 'de';
  const savedList = sessionStorage.getItem('list');
  S.list = savedList === ALL || listsFor().some((l) => l.id === savedList) ? savedList : ALL;
  if (shared) S.tab = 'food';
  initBack();
}
// Anmeldung prüfen: 'ok' | 'offline' | 'error' (letzter Stand bleibt) | 'out' (nicht angemeldet oder kein Zugang)
async function connect() {
  sb.auth.lastRefreshFailure = null; // Sperre von supabase-js nach Netzfehlern aufheben, sonst bis zu 1 Minute Wartezeit
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    if (storedUid()) return 'offline'; // Anmeldung ist noch da, ließ sich nur nicht erneuern
    await forget(); S.session = null; S.me = null; return 'out';
  }
  if (S.session && S.session.user.id !== session.user.id) { leaving = true; await forget(); location.reload(); return 'out'; }
  const { data: key, error: e1 } = await sb.rpc('my_key');
  if (e1) { loadFail(e1); return isNet(e1) ? 'offline' : 'error'; }
  if (!key) { await forget(); S.session = session; S.me = null; return 'out'; }
  const { data: members, error } = await sb.from('members').select('key,name,lang,color');
  const me = members?.find((m) => m.key === key);
  if (error || !me) { fail(error || new Error('Mitgliederliste nicht lesbar')); return error && isNet(error) ? 'offline' : 'error'; }
  const first = !S.me;
  S.session = session; S.members = members; setMe(me);
  if (first) render();
  return 'ok';
}
// Einmal je Sitzung nach dem ersten Laden: Push auffrischen, geteilten Link öffnen, Änderungen live empfangen
let liveStarted = false;
function goLive() {
  if (liveStarted) return;
  liveStarted = true;
  checkPush().then(renderBg);
  if (shared) food.importUrl(shared);
  // Neuer Hinweis (z. B. Termin vom Partner): sofort anzeigen und Termine neu laden
  sb.channel('aldenios-notices').on('postgres_changes', { event: '*', schema: 'public', table: 'notices' }, async () => {
    await loadNotices(); expireEvents(); await (S.tab === 'cal' ? reloadEvents() : loadEvents(today(), addDays(today(), 6))); if (!$dlg.open) render();
  }).subscribe();
  let timer;
  const taskRefresh = () => { clearTimeout(timer); timer = setTimeout(async () => { await steady(loadTasks); render(); }, 400); };
  sb.channel('aldenios').on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, taskRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'subtasks' }, taskRefresh).subscribe();
  // Essensplan live abgleichen (z. B. wenn der/die andere gerade plant)
  let mtimer;
  const mealRefresh = () => { clearTimeout(mtimer); mtimer = setTimeout(async () => { await (S.tab === 'cal' ? loadCal() : loadMeals()); if (!$dlg.open) render(); }, 600); };
  sb.channel('aldenios-meals').on('postgres_changes', { event: '*', schema: 'public', table: 'meal_days' }, mealRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'meal_dishes' }, mealRefresh).subscribe();
  // Einkaufsliste und Wünsche live: beim gemeinsamen Einkaufen sieht jeder sofort, was abgehakt ist
  let stimer;
  const shopRefresh = () => { clearTimeout(stimer); stimer = setTimeout(async () => { if (!S.shop.loaded) return; await shop.loadShop(); if (S.tab === 'food' && S.food.sub !== 'recipes' && !$dlg.open && !document.activeElement?.matches('.sinput,.winput')) render(); }, 500); };
  sb.channel('aldenios-shop').on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_items' }, shopRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wishes' }, shopRefresh).subscribe();
}

if (!configured) render();
else {
  // Erst den letzten Stand zeigen, dann sofort abgleichen
  const snap = await readSnapshot();
  if (snap && snap.uid === storedUid()) { restoreSnapshot(snap); render(); } else if (snap) await clearSnapshot();
  sb.auth.onAuthStateChange((evt) => {
    if ((evt === 'SIGNED_IN' || evt === 'TOKEN_REFRESHED') && !S.live) setTimeout(refresh);
    if (evt === 'SIGNED_OUT' && !leaving) { S.live = false; forget(); S.session = null; S.me = null; S.stale = null; render(); }
  });
  await refresh();
}
