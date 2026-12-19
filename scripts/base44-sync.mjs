// AldenIOs – Daten aus der alten Base44-Essens-App übernehmen (läuft in GitHub Actions)
// Übergangslösung: Solange die Essensplanung noch in Base44 passiert, gleicht dieses Skript
// stündlich ab. Base44 ist dabei die Quelle: Einträge, die aus Base44 stammen (b44_id),
// werden überschrieben oder gelöscht. Alles, was direkt in AldenIOs angelegt wurde, bleibt unberührt.
// Gibt absichtlich nur Anzahlen aus, keine Inhalte, weil Action-Logs öffentlich sind.

const env = process.env;
const B44 = env.B44_API_BASE || 'https://mmmm-mumsigmatmedmatti.base44.app/api';
const SB = env.SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_KEY;
const BUCKET = 'recipe-images';
if (!SB || !KEY) throw new Error('SUPABASE_URL und SUPABASE_SERVICE_KEY fehlen');

const sbHeaders = { apikey: KEY, Authorization: `Bearer ${KEY}` };

async function b44(entity) {
  const headers = env.B44_TOKEN ? { Authorization: `Bearer ${env.B44_TOKEN}` } : {};
  const r = await fetch(`${B44}/entities/${entity}?limit=5000`, { headers });
  if (!r.ok) throw new Error(`Base44 ${entity}: ${r.status}`);
  const j = await r.json();
  if (!Array.isArray(j)) throw new Error(`Base44 ${entity}: unerwartete Antwort`);
  return j.filter((x) => !x.is_sample);
}

async function rest(method, path, body, prefer = 'return=representation') {
  const r = await fetch(`${SB}/rest/v1/${path}`, {
    method,
    headers: { ...sbHeaders, 'Content-Type': 'application/json', Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Supabase ${method} ${path.split('?')[0]}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const upsert = (table, rows, conflict) =>
  rows.length ? rest('POST', `${table}?on_conflict=${conflict}`, rows, 'resolution=merge-duplicates,return=representation') : [];
const inList = (vals) => `(${vals.map((v) => `"${String(v).replace(/"/g, '')}"`).join(',')})`;

// Einträge aus Base44 löschen, die es dort nicht mehr gibt
async function prune(table, keepIds, extra = '') {
  const filter = keepIds.length ? `b44_id=not.in.${inList(keepIds)}` : 'b44_id=not.is.null';
  const gone = await rest('DELETE', `${table}?b44_id=not.is.null&${filter}${extra}`);
  return gone?.length ?? 0;
}

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const stars = (v) => { const n = Math.round(num(v)); return n >= 1 && n <= 5 ? n : null; };
const clean = (s) => { const v = String(s ?? '').trim(); return v || null; };

async function copyImage(b44Id, url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Download ' + r.status);
  let type = (r.headers.get('content-type') || '').split(';')[0];
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) type = /\.png$/i.test(url) ? 'image/png' : /\.webp$/i.test(url) ? 'image/webp' : 'image/jpeg';
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  const path = `b44/${b44Id}.${ext}`;
  const up = await fetch(`${SB}/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST',
    headers: { ...sbHeaders, 'Content-Type': type, 'x-upsert': 'true' },
    body: Buffer.from(await r.arrayBuffer()),
  });
  if (!up.ok) throw new Error(`Upload ${up.status} (${Math.round(Number(r.headers.get('content-length') || 0) / 1024)} KB)`);
  return path;
}

function mondayOf(date) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

async function main() {
  const [recipes, plans, shopping, wishes] = await Promise.all(['Recipe', 'MealPlan', 'ShoppingListItem', 'Wish'].map(b44));
  // Schutz: Wenn Base44 plötzlich nichts liefert, lieber nichts löschen.
  if (!recipes.length) throw new Error('Base44 lieferte keine Rezepte – Abbruch ohne Änderungen');

  // --- Rezepte (mit Bildern) ---
  // Rezepte, die in AldenIOs bearbeitet wurden (edited_by), gehören ab dann AldenIOs und bleiben unberührt.
  const existing = await rest('GET', 'recipes?select=id,b44_id,b44_image,image_path,edited_by&b44_id=not.is.null');
  const known = new Map(existing.map((r) => [r.b44_id, r]));
  let images = 0, kept = 0;
  const imageErrors = [];
  const recipeRows = [];
  for (const r of recipes) {
    const old = known.get(r.id);
    if (old?.edited_by) { kept++; continue; }
    let image_path = old?.image_path ?? null;
    const url = clean(r.image_url);
    if (url && (old?.b44_image !== url || !image_path)) {
      try { image_path = await copyImage(r.id, url); images++; } catch (e) { imageErrors.push(e.message); }
    }
    if (!url) image_path = null;
    recipeRows.push({
      b44_id: r.id,
      b44_image: url,
      image_path,
      name: clean(r.name) ?? '?',
      type: clean(r.type) ?? 'Hauptspeise',
      servings: num(r.servings, 4) || 4,
      prep_min: Math.round(num(r.prep_time)),
      cook_min: Math.round(num(r.cook_time)),
      effort: stars(r.effort),
      rating: stars(r.rating),
      tags: Array.isArray(r.tags) ? r.tags.filter(Boolean).map(String) : [],
      ingredients: (r.ingredients ?? []).filter((i) => clean(i?.name)).map((i) => ({ name: clean(i.name), amount: clean(i.amount), unit: clean(i.unit) })),
      instructions: clean(r.instructions),
    });
  }
  const savedRecipes = await upsert('recipes', recipeRows, 'b44_id');
  const recipeId = new Map([...existing, ...savedRecipes].map((r) => [r.b44_id, r.id]));
  const recipesGone = await prune('recipes', recipes.map((r) => r.id), '&edited_by=is.null');

  // --- Essensplan (pro Tag zusammengefasst) ---
  const byDate = new Map();
  for (const p of [...plans].sort((a, b) => String(a.created_date).localeCompare(String(b.created_date)))) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date ?? '')) continue;
    const day = byDate.get(p.date) ?? { date: p.date, b44_id: p.id, notes: [], dishes: [] };
    if (clean(p.notes)) day.notes.push(clean(p.notes));
    day.dishes.push(...(p.dishes ?? []));
    byDate.set(p.date, day);
  }
  // Tage, die in AldenIOs geplant wurden (edited_by), gehören ab dann AldenIOs
  const edited = new Set((await rest('GET', 'meal_days?select=date&edited_by=not.is.null')).map((d) => d.date));
  const days = [...byDate.values()].filter((d) => !edited.has(d.date));
  await upsert('meal_days', days.map((d) => ({ date: d.date, b44_id: d.b44_id, notes: d.notes.join(' · ') || null })), 'date');
  const daysGone = await prune('meal_days', days.map((d) => d.b44_id));
  if (days.length) await rest('DELETE', `meal_dishes?date=in.${inList(days.map((d) => d.date))}`, undefined, 'return=minimal');
  const dishRows = [];
  for (const d of days) {
    d.dishes.forEach((x, i) => {
      const rid = x.recipe_id ? recipeId.get(x.recipe_id) ?? null : null;
      const label = clean(x.label);
      if (rid || label) dishRows.push({ date: d.date, recipe_id: rid, label, position: i });
    });
  }
  if (dishRows.length) await rest('POST', 'meal_dishes', dishRows, 'return=minimal');

  // --- Einkaufsliste: nur die aktuelle und kommende Wochen, offene Einträge, ohne Doppelte ---
  const week = mondayOf(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date()));
  const seen = new Set();
  const shopRows = [];
  for (const s of shopping) {
    if (!clean(s.name) || (s.week_key ?? '') < week) continue;
    const k = `${clean(s.name).toLowerCase()}|${clean(s.unit) ?? ''}`;
    if (seen.has(k)) continue;
    seen.add(k);
    shopRows.push({ b44_id: s.id, name: clean(s.name), amount: clean(s.amount), unit: clean(s.unit), checked: !!s.checked, source: s.is_manual ? 'manual' : 'plan' });
  }
  await upsert('shopping_items', shopRows, 'b44_id');
  const shopGone = await prune('shopping_items', shopRows.map((s) => s.b44_id));

  // --- Wünsche ---
  const wishRows = wishes.filter((w) => clean(w.text)).map((w) => ({ b44_id: w.id, text: clean(w.text), done: !!w.done, created_at: w.created_date ? w.created_date + 'Z' : new Date().toISOString() }));
  await upsert('wishes', wishRows, 'b44_id');
  const wishesGone = await prune('wishes', wishRows.map((w) => w.b44_id));

  console.log(`Rezepte: ${recipeRows.length} abgeglichen, ${kept} in AldenIOs bearbeitet (Bilder neu kopiert: ${images}, gelöscht: ${recipesGone})`);
  if (imageErrors.length) console.log(`Bilder mit Fehler: ${imageErrors.length} (${[...new Set(imageErrors)].join('; ')})`);
  console.log(`Essensplan: ${days.length} Tage, ${dishRows.length} Gerichte, ${edited.size} Tage in AldenIOs geplant (gelöscht: ${daysGone})`);
  console.log(`Einkaufsliste: ${shopRows.length} Einträge ab Woche ${week} (gelöscht: ${shopGone})`);
  console.log(`Wünsche: ${wishRows.length} (gelöscht: ${wishesGone})`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
