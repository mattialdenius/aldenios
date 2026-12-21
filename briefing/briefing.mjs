// AldenIOs – Morgenbriefing per WhatsApp (läuft in GitHub Actions)
// Gibt absichtlich keine Termine o. Ä. im Log aus, weil Action-Logs sichtbar sein können.
import { createSign } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { weatherText } from './weather-codes.mjs';

const env = process.env;
const TZ = 'Europe/Berlin';

// Versandzeiten (Berliner Zeit):
//   Mo–Fr: Matti 6:00, Malin 6:30
//   Sa–So: beide 8:00
// GitHub startet geplante Läufe oft verspätet oder lässt einzelne aus. Deshalb läuft der
// Workflow mehrmals am Morgen; jeder Lauf schickt alle fälligen Briefings, die heute noch
// nicht verschickt wurden (Merker in SENT_DIR, per Actions-Cache von Lauf zu Lauf weitergereicht).
// Ist ein Briefing mehr als LATE_HOURS überfällig, wird es nicht mehr nachgeschickt.
const SLOTS = {
  weekday: { '06:00': ['matti'], '06:30': ['malin'] },
  weekend: { '08:00': ['matti', 'malin'] },
};
const LATE_HOURS = 3;
const SENT_DIR = env.SENT_DIR || '.briefing-sent';

function berlinNow(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((x) => [x.type, x.value]));
  return { wd: parts.weekday, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const sentFile = (key) => join(SENT_DIR, `${today}-${key}`);
const alreadySent = (key) => existsSync(sentFile(key));
function markSent(key) {
  mkdirSync(SENT_DIR, { recursive: true });
  writeFileSync(sentFile(key), new Date().toISOString());
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, 'sent=true\n');
}

// Wächter: Ist ein Briefing 45 Minuten nach seiner Zeit noch nicht raus, schlägt der Lauf
// einmal am Tag fehl. GitHub schickt dann eine E-Mail über den fehlgeschlagenen Lauf.
const ALERT_AFTER_MIN = 45;
const hasWhatsApp = (k) => Boolean(env[`${k.toUpperCase()}_PHONE`] && env[`${k.toUpperCase()}_CALLMEBOT_KEY`]);
function watchdog() {
  if (env.FORCE === 'true' || env.MARK_ONLY === 'true' || env.DRY_RUN === '1') return;
  if (alreadySent('alert')) return;
  const { wd, minutes } = berlinNow();
  const slots = SLOTS[wd === 'Sat' || wd === 'Sun' ? 'weekend' : 'weekday'];
  const missing = [];
  for (const [time, keys] of Object.entries(slots)) {
    const [h, m] = time.split(':').map(Number);
    if (minutes - (h * 60 + m) < ALERT_AFTER_MIN) continue;
    for (const k of keys) if (hasWhatsApp(k) && !alreadySent(k) && !missing.includes(k)) missing.push(k);
  }
  if (!missing.length) return;
  markSent('alert');
  console.error(`ACHTUNG: Briefing heute noch nicht verschickt für: ${missing.join(', ')}`);
  process.exitCode = 1;
}

// Liefert die Schlüssel der Personen, die jetzt ihr Briefing bekommen.
function recipients() {
  if (env.FORCE === 'true') return ['matti', 'malin'];
  const { wd, minutes } = berlinNow();
  const slots = SLOTS[wd === 'Sat' || wd === 'Sun' ? 'weekend' : 'weekday'];
  const due = [];
  for (const [time, keys] of Object.entries(slots)) {
    const [h, m] = time.split(':').map(Number);
    const late = minutes - (h * 60 + m);
    if (late < 0 || late > LATE_HOURS * 60) continue;
    for (const k of keys) if (!alreadySent(k) && !due.includes(k)) due.push(k);
  }
  return due;
}

const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); // YYYY-MM-DD

async function googleToken() {
  const sa = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/calendar.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  });
  if (!r.ok) throw new Error('Google-Token: ' + r.status);
  return (await r.json()).access_token;
}

async function events(token, calId) {
  if (!calId) return [];
  const u = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events`);
  const start = new Date(today + 'T00:00:00Z'); start.setUTCHours(start.getUTCHours() - 3);
  const end = new Date(today + 'T23:59:59Z'); end.setUTCHours(end.getUTCHours() + 3);
  u.search = new URLSearchParams({ timeMin: start.toISOString(), timeMax: end.toISOString(), singleEvents: 'true', orderBy: 'startTime', timeZone: TZ }).toString();
  const r = await fetch(u, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) { console.log('Kalender nicht lesbar:', r.status); return []; }
  const j = await r.json();
  return (j.items ?? []).filter((e) => e.status !== 'cancelled').map((e) => {
    const allDay = !!e.start?.date;
    const startDay = allDay ? e.start.date : new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(e.start.dateTime));
    const endDay = allDay ? e.end.date : startDay;
    return {
      title: e.summary ?? '', allDay,
      onToday: allDay ? (startDay <= today && today < endDay) : startDay === today,
      time: allDay ? '' : new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(e.start.dateTime)),
      work: e.extendedProperties?.private?.aldenios_work === '1',
    };
  }).filter((e) => e.onToday);
}

// Essen heute aus der eigenen Datenbank (Rezepte, Essensplan)
async function meal() {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return null;
  try {
    const q = new URLSearchParams({ select: 'notes,meal_dishes(position,label,recipe:recipes(name,type))', date: `eq.${today}` });
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/meal_days?${q}`, { headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` } });
    if (!r.ok) { console.log('Essensplan nicht lesbar:', r.status); return null; }
    const day = (await r.json())[0];
    if (!day) return null;
    const main = [], sides = [];
    for (const d of [...day.meal_dishes].sort((a, b) => a.position - b.position)) {
      const name = d.recipe?.name ?? d.label; if (!name) continue;
      (d.recipe?.type === 'Beilage' ? sides : main).push(name);
    }
    if (day.notes) (main.length || sides.length ? sides : main).push(day.notes);
    return { main, sides };
  } catch { console.log('Essensplan nicht lesbar'); return null; }
}

async function location() {
  const fallback = { name: 'Freudenstadt', lat: 48.4637, lon: 8.4111 };
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return fallback;
  try {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/settings?key=eq.weather_location&select=value`, { headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` } });
    const j = await r.json();
    return j?.[0]?.value ?? fallback;
  } catch { return fallback; }
}

// Offene Aufgaben, die heute fällig oder überfällig sind (alle; gefiltert wird pro Person).
async function dueTasks() {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return [];
  try {
    const q = new URLSearchParams({ select: 'title,owner,scope,also_other,urgency,due', done: 'eq.false', due: `lte.${today}` });
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/tasks?${q}`, { headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` } });
    if (!r.ok) { console.log('Aufgaben nicht lesbar:', r.status); return []; }
    return await r.json();
  } catch { console.log('Aufgaben nicht lesbar'); return []; }
}

// Sichtbarkeit wie in der App: eigene Aufgaben (privat + dienstlich), Familienliste
// und die privaten des Partners – dienstliche des anderen nie (außer auch privat markiert).
function tasksFor(key, all) {
  const late = (x) => (x.due < today ? 1 : 0);
  return all
    .filter((x) => x.scope === 'familie' || x.owner === key || x.scope === 'privat' || x.also_other)
    .sort((a, b) => late(b) - late(a) || b.urgency - a.urgency || a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
}

async function weather(loc) {
  // past_days=1, damit auch die vergangene Nacht (gestern Abend bis heute früh) dabei ist.
  const hourly = 'temperature_2m,soil_temperature_0cm,dew_point_2m,precipitation,snowfall,weather_code';
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&hourly=${hourly}&past_days=1&timezone=${encodeURIComponent(TZ)}&forecast_days=1`;
  const j = await (await fetch(u)).json();
  const d = j.daily;
  const i = d.time.indexOf(today) >= 0 ? d.time.indexOf(today) : d.time.length - 1;
  return {
    code: d.weather_code[i], max: Math.round(d.temperature_2m_max[i]), min: Math.round(d.temperature_2m_min[i]), rain: d.precipitation_probability_max[i],
    ...nightAndIce(j.hourly),
  };
}

// Nacht = gestern 20:00 bis heute 8:00. Glätte wird für die Nacht und den Vormittag (bis 11:00) geprüft.
// Faustregeln (kein amtlicher Wetterdienst):
//   Glatteis: gefrierender Regen/Niesel (WMO 56, 57, 66, 67)
//   Schneeglätte: Schneefall bei höchstens +1 °C
//   überfrierende Nässe: Niederschlag in der Nacht und danach Luft oder Boden um/unter 0 °C
//   Reifglätte: Boden unter 0 °C und Luft fast gesättigt (Taupunkt höchstens 1 K unter Lufttemperatur)
export function nightAndIce(h) {
  if (!h?.time?.length) return { night: null, ice: null };
  const yest = new Date(today + 'T12:00:00Z'); yest.setUTCDate(yest.getUTCDate() - 1);
  const y = yest.toISOString().slice(0, 10);
  const idx = (from, to) => h.time.map((t, k) => (t >= from && t < to ? k : -1)).filter((k) => k >= 0);
  const nightIdx = idx(`${y}T20:00`, `${today}T08:00`);
  const riskIdx = idx(`${y}T20:00`, `${today}T11:00`);
  const val = (key, k) => (h[key]?.[k] ?? null);
  const temps = nightIdx.map((k) => val('temperature_2m', k)).filter((v) => v != null);
  const night = temps.length ? Math.round(Math.min(...temps)) : null;
  let ice = null, wet = false;
  const rank = { glatteis: 4, schnee: 3, naesse: 2, reif: 1 };
  const raise = (r) => { if (!ice || rank[r] > rank[ice]) ice = r; };
  for (const k of riskIdx) {
    const t = val('temperature_2m', k), soil = val('soil_temperature_0cm', k) ?? t, dew = val('dew_point_2m', k);
    const pr = val('precipitation', k) ?? 0, sn = val('snowfall', k) ?? 0, code = val('weather_code', k);
    if (t == null) continue;
    const cold = Math.min(t, soil);
    if ([56, 57, 66, 67].includes(code)) raise('glatteis');
    if (sn > 0 && t <= 1) raise('schnee');
    if (wet && cold <= 0) raise('naesse');
    if (soil < 0 && dew != null && t - dew <= 1) raise('reif');
    if (pr > 0 && cold > 0) wet = true;
  }
  return { night, ice };
}

const GREET = {
  de: ['Guten Morgen', 'Einen schönen guten Morgen', 'Moin', 'Guten Morgen und einen guten Start'],
  sv: ['God morgon', 'En riktigt god morgon', 'Hej och god morgon', 'God morgon och en bra start'],
};

function compose(lang, key, name, evs, tasks, w, loc, food) {
  const L = lang === 'sv' ? 'sv-SE' : 'de-DE';
  const dayTxt = new Intl.DateTimeFormat(L, { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const g = GREET[lang][new Date().getUTCDate() % GREET[lang].length];
  const t = lang === 'sv'
    ? { today: 'Idag är det', ev: 'Dina händelser', none: 'Inga händelser idag – njut av dagen!', allday: 'heldag', work: 'jobb', fam: 'familj', tasks: 'Dina uppgifter idag', notasks: 'Inga uppgifter förfaller idag.', overdue: 'försenad sedan', urgent: 'brådskande', privat: 'privat', dienstlich: 'jobb', weather: 'Väder i', rain: 'nederbörd', night: 'Kallast i natt', iceWarn: 'Risk för halka', noIce: 'Ingen halka väntas på vägarna.', ice: { glatteis: 'underkylt regn, ishalka', schnee: 'snöhalka', naesse: 'blöta vägar som fryser', reif: 'rimfrost' }, food: 'Dagens mat', with: 'med', nofood: 'Ingen mat planerad än.', bye: 'Ha en fin dag! 💛' }
    : { today: 'Heute ist', ev: 'Deine Termine', none: 'Heute keine Termine – genieß den Tag!', allday: 'ganztägig', work: 'dienstlich', fam: 'Familie', tasks: 'Deine Aufgaben heute', notasks: 'Heute ist keine Aufgabe fällig.', overdue: 'überfällig seit', urgent: 'dringend', privat: 'privat', dienstlich: 'dienstlich', weather: 'Wetter in', rain: 'Niederschlag', night: 'Heute Nacht am kältesten', iceWarn: 'Achtung Glätte möglich', noIce: 'Keine Glätte auf den Straßen zu erwarten.', ice: { glatteis: 'gefrierender Regen, Glatteis', schnee: 'Schneeglätte', naesse: 'überfrierende Nässe', reif: 'Reifglätte' }, food: 'Essen heute', with: 'mit', nofood: 'Noch kein Essen geplant.', bye: 'Hab einen schönen Tag! 💛' };
  const lines = [`☀️ ${g}, ${name}!`, `${t.today} ${dayTxt}.`, ''];
  lines.push(`📅 ${t.ev}:`);
  if (!evs.length) lines.push(t.none);
  for (const e of evs) {
    const tags = [e.fam ? t.fam : '', e.work ? t.work : ''].filter(Boolean).join(', ');
    lines.push(`• ${e.allDay ? t.allday : e.time} ${e.title}${tags ? ` (${tags})` : ''}`);
  }
  lines.push('', `✅ ${t.tasks}:`);
  if (!tasks.length) lines.push(t.notasks);
  const other = { matti: 'Malin', malin: 'Matti' }[key];
  const dShort = (d) => new Intl.DateTimeFormat(L, { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(d + 'T12:00:00Z'));
  for (const x of tasks) {
    const cat = x.scope === 'familie' ? t.fam
      : x.owner === key ? (x.also_other ? `${t.privat}+${t.dienstlich}` : t[x.scope])
      : `${other}, ${t.privat}`;
    const tags = [cat, x.urgency === 3 ? t.urgent : '', x.due < today ? `${t.overdue} ${dShort(x.due)}` : ''].filter(Boolean).join(', ');
    lines.push(`${x.due < today ? '⚠️' : '•'} ${x.title} (${tags})`);
  }
  lines.push('', `🌤️ ${t.weather} ${loc.name}: ${weatherText(w.code, lang)}, ${w.max}° / ${w.min}°, ${t.rain} ${w.rain ?? 0} %`);
  if (w.night != null) lines.push(`🌙 ${t.night}: ${w.night}°`);
  if (w.ice) lines.push(`🧊 ${t.iceWarn}: ${t.ice[w.ice]}!`);
  else if (w.night != null) lines.push(t.noIce);
  lines.push('');
  if (food && food.main.length + food.sides.length) {
    const main = food.main.join(', ') || food.sides.shift();
    lines.push(`🍽️ ${t.food}: ${main}${food.sides.length ? ` ${t.with} ${food.sides.join(', ')}` : ''}`);
  } else lines.push(`🍽️ ${t.nofood}`);
  lines.push('', t.bye);
  return lines.join('\n');
}

async function send(phone, apikey, text) {
  const u = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(apikey)}`;
  const r = await fetch(u);
  return r.ok;
}

async function main() {
  const who = recipients();
  if (!who.length) { console.log('Gerade ist kein Briefing fällig – übersprungen.'); watchdog(); return; }
  if (env.MARK_ONLY === 'true') {
    for (const k of who) { markSent(k); console.log(`${k}: als heute erledigt markiert (nicht gesendet)`); }
    return;
  }
  const token = env.GOOGLE_SERVICE_ACCOUNT ? await googleToken() : null;
  const fam = token ? (await events(token, env.CAL_FAMILIE)).map((e) => ({ ...e, fam: true })) : [];
  const loc = await location();
  const [w, food, allTasks] = await Promise.all([weather(loc), meal(), dueTasks()]);
  const people = [
    { key: 'matti', name: 'Matti', lang: 'de', cal: env.CAL_MATTI, phone: env.MATTI_PHONE, apikey: env.MATTI_CALLMEBOT_KEY },
    { key: 'malin', name: 'Malin', lang: 'sv', cal: env.CAL_MALIN, phone: env.MALIN_PHONE, apikey: env.MALIN_CALLMEBOT_KEY },
  ].filter((p) => who.includes(p.key));
  let failed = 0;
  for (const p of people) {
    if (env.DRY_RUN === '1') {
      const own = token ? await events(token, p.cal) : [];
      console.log(compose(p.lang, p.key, p.name, [...own, ...fam], tasksFor(p.key, allTasks), w, loc, food ? { main: [...food.main], sides: [...food.sides] } : null) + '\n---');
      continue;
    }
    if (!p.phone || !p.apikey) { console.log(`${p.name}: keine WhatsApp-Daten hinterlegt – übersprungen.`); continue; }
    const own = token ? await events(token, p.cal) : [];
    const evs = [...own, ...fam].sort((a, b) => (a.allDay ? '00:00' : a.time).localeCompare(b.allDay ? '00:00' : b.time));
    const ok = await send(p.phone, p.apikey, compose(p.lang, p.key, p.name, evs, tasksFor(p.key, allTasks), w, loc, food ? { main: [...food.main], sides: [...food.sides] } : null));
    console.log(`${p.name}: ${ok ? 'gesendet' : 'FEHLER beim Senden'}`);
    if (ok) markSent(p.key); else failed++;
  }
  watchdog();
  if (failed) process.exit(1);
}

main().catch((e) => { console.error('Briefing fehlgeschlagen:', e.message); process.exit(1); });
