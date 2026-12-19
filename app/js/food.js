// AldenIOs – Essen: Rezepte
// Wird von app.js mit dem gemeinsamen Zustand und den Helfern eingerichtet (setupFood).

// ---------- Texte ----------
const FT = {
  de: {
    recipes: 'Rezepte', recipeWord: 'Rezepte', newRecipe: 'Neues Rezept', editRecipe: 'Rezept bearbeiten', all: 'Alle',
    search: 'Rezept suchen …', sortBy: 'Sortieren', sName: 'Name', sLast: 'Zuletzt', sMost: 'Häufig',
    none: 'Keine Rezepte gefunden.', loadError: 'Rezepte konnten nicht geladen werden.',
    servings: 'Portionen', prep: 'Vorbereitung', cook: 'Kochzeit', min: 'Min.', effort: 'Aufwand', rating: 'Bewertung',
    ingredients: 'Zutaten', instructions: 'Zubereitung', noIngredients: 'Keine Zutaten eingetragen.', source: 'Quelle',
    cooked: (n) => (n === 1 ? '1× gekocht' : `${n}× gekocht`), lastCooked: 'zuletzt', neverCooked: 'Noch nie gekocht',
    fName: 'Name', fType: 'Art', fImage: 'Bild', fRemoveImage: 'Bild entfernen', fTags: 'Schlagwörter (mit Komma getrennt)',
    fIngredients: 'Zutaten (eine pro Zeile, z. B. „200 g Mehl“)', fInstructions: 'Zubereitung', fSource: 'Link zum Originalrezept',
    edit: 'Bearbeiten', close: 'Schließen', delete: 'Löschen', deleteConfirm: 'Wirklich löschen?', cancel: 'Abbrechen', save: 'Speichern',
    saved: 'Gespeichert', deleted: 'Gelöscht', imageError: 'Bild konnte nicht hochgeladen werden.', less: 'Weniger', more: 'Mehr',
    importTitle: 'Rezept aus dem Internet', importBtn: 'Rezept per Link übernehmen', importHint: 'Link zur Rezeptseite einfügen, z. B. von Chefkoch, ICA oder Köket.', importUrl: 'Link', importGo: 'Übernehmen',
    importing: 'Rezept wird gelesen …', importPartial: 'Auf dieser Seite steht kein vollständiges Rezept. Name und Bild sind übernommen, den Rest bitte ergänzen.', importCheck: 'Bitte kurz prüfen und speichern.', importError: 'Diese Seite konnte nicht gelesen werden.',
    types: { Hauptspeise: 'Hauptspeise', Beilage: 'Beilage', Dessert: 'Dessert', Fika: 'Fika', Drink: 'Drink' },
  },
  sv: {
    recipes: 'Recept', recipeWord: 'recept', newRecipe: 'Nytt recept', editRecipe: 'Redigera recept', all: 'Alla',
    search: 'Sök recept …', sortBy: 'Sortera', sName: 'Namn', sLast: 'Senast', sMost: 'Oftast',
    none: 'Inga recept hittades.', loadError: 'Recepten kunde inte laddas.',
    servings: 'Portioner', prep: 'Förberedelse', cook: 'Tillagning', min: 'min', effort: 'Arbetsinsats', rating: 'Betyg',
    ingredients: 'Ingredienser', instructions: 'Gör så här', noIngredients: 'Inga ingredienser angivna.', source: 'Källa',
    cooked: (n) => `lagad ${n} gång${n === 1 ? '' : 'er'}`, lastCooked: 'senast', neverCooked: 'Aldrig lagad än',
    fName: 'Namn', fType: 'Typ', fImage: 'Bild', fRemoveImage: 'Ta bort bild', fTags: 'Taggar (kommaseparerade)',
    fIngredients: 'Ingredienser (en per rad, t.ex. ”2 dl grädde”)', fInstructions: 'Gör så här', fSource: 'Länk till originalreceptet',
    edit: 'Redigera', close: 'Stäng', delete: 'Ta bort', deleteConfirm: 'Verkligen ta bort?', cancel: 'Avbryt', save: 'Spara',
    saved: 'Sparat', deleted: 'Borttaget', imageError: 'Bilden kunde inte laddas upp.', less: 'Färre', more: 'Fler',
    importTitle: 'Recept från nätet', importBtn: 'Hämta recept via länk', importHint: 'Klistra in länken till receptsidan, t.ex. från ICA, Köket eller Arla.', importUrl: 'Länk', importGo: 'Hämta',
    importing: 'Receptet läses in …', importPartial: 'Sidan innehåller inget fullständigt recept. Namn och bild är hämtade, fyll i resten.', importCheck: 'Kontrollera snabbt och spara.', importError: 'Sidan kunde inte läsas.',
    types: { Hauptspeise: 'Huvudrätt', Beilage: 'Tillbehör', Dessert: 'Efterrätt', Fika: 'Fika', Drink: 'Dryck' },
  },
};
const TYPES = Object.keys(FT.de.types);

// ---------- Zutaten: Text <-> Menge, Einheit, Name ----------
const UNITS = ['g', 'kg', 'mg', 'ml', 'cl', 'dl', 'l', 'EL', 'TL', 'msk', 'tsk', 'krm', 'St', 'Stk', 'Stück', 'st', 'Prise', 'Prisen', 'Bund', 'Zehe', 'Zehen',
  'Scheibe', 'Scheiben', 'Dose', 'Dosen', 'Pck', 'Pck.', 'Päckchen', 'Packung', 'Becher', 'Glas', 'Tasse', 'Tassen', 'Handvoll', 'Ring', 'Teil', 'Teile',
  'förp', 'burk', 'burkar', 'paket', 'påse', 'klyfta', 'klyftor', 'skiva', 'skivor', 'kruka', 'knippe', 'nypa', 'tetra', 'liter', 'cup', 'cups'];
const UNIT_RE = new RegExp(`^(${UNITS.map((u) => u.replace('.', '\\.')).sort((a, b) => b.length - a.length).join('|')})(?=\\s|$)`, 'i');
const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };

export function parseNumber(s) {
  if (s == null) return null;
  let v = String(s).trim().replace(/\s*\/\s*/g, '/');
  if (!v) return null;
  let total = 0;
  for (const [ch, n] of Object.entries(FRACTIONS)) if (v.includes(ch)) { total += n; v = v.replace(ch, '').trim(); }
  if (!v) return total;
  const m = v.match(/^(\d+)\s+(\d+)\/(\d+)$/) || v.match(/^(\d+)\/(\d+)$/);
  if (m) return total + (m.length === 4 ? Number(m[1]) + Number(m[2]) / Number(m[3]) : Number(m[1]) / Number(m[2]));
  const r = v.match(/^(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)$/); // "2-3" → obere Grenze
  if (r) return total + Number(r[2].replace(',', '.'));
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? total + n : null;
}

// "200 g Mehl" → { amount: "200", unit: "g", name: "Mehl" }
export function parseIngredient(line) {
  let s = String(line).trim().replace(/^[-•*]\s*/, '');
  if (!s) return null;
  let amount = null, unit = null;
  const am = s.match(/^((?:\d+\s+\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?|[½¼¾⅓⅔⅛])(?:\s*[½¼¾⅓⅔⅛])?)\s*/);
  if (am) {
    amount = am[1].replace(/\s*\/\s*/g, '/').trim();
    s = s.slice(am[0].length);
    const um = s.match(UNIT_RE) || s.match(/^(g|kg|ml|cl|dl|l)(?=[A-Za-zÄÖÜäöüß])/); // auch "600ml" und "200gMehl"
    if (um) { unit = um[1]; s = s.slice(um[0].length).trim(); }
  }
  const name = s.trim() || (unit ?? '');
  if (!name) return null;
  return { name, amount, unit: name === unit ? null : unit };
}
export const formatIngredient = (i) => [i.amount, i.unit, i.name].filter(Boolean).join(' ');

function scaleAmount(amount, factor, locale) {
  if (factor === 1 || !amount) return amount;
  const n = parseNumber(amount);
  if (n == null) return amount;
  const v = n * factor;
  return v.toLocaleString(locale, { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 });
}

// Bild vor dem Hochladen verkleinern (spart Platz und Ladezeit)
async function shrinkImage(file, max = 1600) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Bild'))), 'image/jpeg', 0.85));
}

export function setupFood(ctx) {
  const { S, sb, A, FORMS, esc, openDialog, render, fail, toast, today, fmt, imageUrls, imgUrl, fnFetch, $dlg } = ctx;
  const L = () => FT[S.lang] ?? FT.de;
  const typeLabel = (k) => L().types[k] ?? k;
  S.food = { recipes: [], cooked: new Map(), loaded: false, error: false, q: '', type: 'all', sort: localStorage.getItem('rsort') || 'name', serv: null };
  const F = S.food;
  let pendingDelete = null;

  async function loadFood() {
    const [r, d] = await Promise.all([
      sb.from('recipes').select('*').order('name'),
      sb.from('meal_dishes').select('recipe_id,date').not('recipe_id', 'is', null).lte('date', today()),
    ]);
    if (r.error) { console.error(r.error); F.error = true; return; }
    F.error = false; F.loaded = true; F.recipes = r.data;
    F.cooked = new Map();
    for (const x of d.data ?? []) {
      const c = F.cooked.get(x.recipe_id) ?? { n: 0, last: '' };
      c.n++; if (x.date > c.last) c.last = x.date;
      F.cooked.set(x.recipe_id, c);
    }
    await imageUrls(F.recipes.map((x) => x.image_path));
  }

  // ---------- Liste ----------
  function filtered() {
    const q = F.q.trim().toLowerCase();
    let list = F.recipes.filter((r) => (F.type === 'all' || r.type === F.type)
      && (!q || r.name.toLowerCase().includes(q) || r.tags.some((x) => x.toLowerCase().includes(q)) || r.ingredients.some((i) => i.name.toLowerCase().includes(q))));
    const c = (r) => F.cooked.get(r.id) ?? { n: 0, last: '' };
    if (F.sort === 'last') list = [...list].sort((a, b) => c(b).last.localeCompare(c(a).last) || a.name.localeCompare(b.name));
    if (F.sort === 'most') list = [...list].sort((a, b) => c(b).n - c(a).n || a.name.localeCompare(b.name));
    return list;
  }
  const minutes = (r) => (r.prep_min || 0) + (r.cook_min || 0);
  const ph = (cls = 'rph') => `<div class="${cls}">${ctx.I.mealBig}</div>`;
  function cardHtml(r) {
    const img = imgUrl(r.image_path), m = minutes(r);
    return `<button class="rcard tilt" data-a="recipe" data-v="${r.id}">
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ph()}
      <span class="rname">${esc(r.name)}</span>
      <span class="rmeta">${esc(typeLabel(r.type))}${m ? ` · ${m} ${esc(L().min)}` : ''}</span></button>`;
  }
  function gridHtml() {
    if (F.error) return `<div class="err">${esc(L().loadError)}</div>`;
    if (!F.loaded) return `<div class="muted">…</div>`;
    const list = filtered();
    return list.length ? list.map(cardHtml).join('') : `<div class="empty">${esc(L().none)}</div>`;
  }

  function viewFood() {
    const l = L();
    const types = [...new Set([...TYPES, ...F.recipes.map((r) => r.type)])].filter((k) => F.recipes.some((r) => r.type === k));
    const chip = (k, label, n) => `<button class="fchip ${F.type === k ? 'on' : 'glass'}" data-a="rtype" data-v="${esc(k)}" ${F.type === k ? 'aria-current="true"' : ''}><span>${esc(label)}</span><span class="n">${n}</span></button>`;
    const sortBtn = (k, label) => `<button data-a="rsort" data-v="${k}" aria-pressed="${F.sort === k}">${esc(label)}</button>`;
    return {
      head: `<div class="hmain"><div><div class="hsub">${F.recipes.length} ${esc(l.recipeWord)}</div><h1>${esc(l.recipes)}</h1></div></div>`,
      lift: `<div class="fchips" role="group" aria-label="${esc(l.fType)}">${chip('all', l.all, F.recipes.length)}${types.map((k) => chip(k, typeLabel(k), F.recipes.filter((r) => r.type === k).length)).join('')}</div>`,
      body: `<section class="recipes">
        <div class="toolbar rtools">
          <input class="rsearch glass" type="search" data-input="rq" value="${esc(F.q)}" placeholder="${esc(l.search)}" aria-label="${esc(l.search)}">
          <div class="seg glass" role="group" aria-label="${esc(l.sortBy)}">${sortBtn('name', l.sName)}${sortBtn('last', l.sLast)}${sortBtn('most', l.sMost)}</div>
          <button class="primary" data-a="rnew">${ctx.I.plus}${esc(l.newRecipe)}</button>
        </div>
        <div class="rgrid" id="rgrid">${gridHtml()}</div>
      </section>`,
    };
  }

  // ---------- Ansicht eines Rezepts ----------
  function recipeDialog(id) {
    const r = F.recipes.find((x) => x.id === id); if (!r) return;
    const l = L(), img = imgUrl(r.image_path), c = F.cooked.get(r.id);
    const base = Number(r.servings) || 4, serv = F.serv?.id === id ? F.serv.n : base, factor = serv / base;
    const dots = (n) => `<span class="dots" aria-label="${n}/5">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
    const meta = [
      `<span class="tag">${esc(typeLabel(r.type))}</span>`,
      r.prep_min ? `<span class="tag">${esc(l.prep)} ${r.prep_min} ${esc(l.min)}</span>` : '',
      r.cook_min ? `<span class="tag">${esc(l.cook)} ${r.cook_min} ${esc(l.min)}</span>` : '',
      r.effort ? `<span class="tag">${esc(l.effort)} ${dots(r.effort)}</span>` : '',
      r.rating ? `<span class="tag">${'★'.repeat(r.rating)}<span class="faint">${'★'.repeat(5 - r.rating)}</span></span>` : '',
      ...r.tags.map((x) => `<span class="tag">${esc(x)}</span>`),
    ].join('');
    const cooked = c ? `${esc(l.cooked(c.n))} · ${esc(l.lastCooked)} ${esc(fmt(c.last, { day: 'numeric', month: 'short', year: 'numeric' }))}` : esc(l.neverCooked);
    const ings = r.ingredients.length
      ? `<ul class="ings">${r.ingredients.map((i) => `<li><span class="amt">${esc([scaleAmount(i.amount, factor, ctx.t().locale), i.unit].filter(Boolean).join(' '))}</span><span>${esc(i.name)}</span></li>`).join('')}</ul>`
      : `<div class="muted">${esc(l.noIngredients)}</div>`;
    let src = '';
    try { if (r.source_url) src = `<p class="small"><a href="${esc(new URL(r.source_url).href)}" target="_blank" rel="noopener noreferrer">${esc(l.source)}: ${esc(new URL(r.source_url).hostname)}</a></p>`; } catch { /* keine gültige Adresse */ }
    openDialog(`<div class="rdetail">
      ${img ? `<img class="rhero" src="${esc(img)}" alt="">` : ''}
      <h2>${esc(r.name)}</h2>
      <div class="chips">${meta}</div>
      <div class="small muted">${cooked}</div>
      <div class="rsec"><div class="rsec-h"><h3>${esc(l.ingredients)}</h3>
        <div class="stepper" role="group" aria-label="${esc(l.servings)}"><button type="button" class="iconbtn" data-a="rserv" data-v="${id}|-1" aria-label="${esc(l.less)}">−</button><span>${serv} ${esc(l.servings)}</span><button type="button" class="iconbtn" data-a="rserv" data-v="${id}|1" aria-label="${esc(l.more)}">+</button></div></div>
        ${ings}</div>
      ${r.instructions ? `<div class="rsec"><h3>${esc(l.instructions)}</h3><div class="instr">${esc(r.instructions)}</div></div>` : ''}
      ${src}
      <div class="btnrow"><button type="button" class="secondary" data-a="closedlg">${esc(l.close)}</button><button type="button" class="primary" data-a="redit" data-v="${id}">${ctx.I.edit}${esc(l.edit)}</button></div>
    </div>`);
  }

  // ---------- Bearbeiten ----------
  // r mit id = bearbeiten; r ohne id = neues Rezept mit vorausgefüllten Werten (z. B. aus dem Link-Import)
  function editDialog(r, note = '') {
    const l = L(), img = r ? imgUrl(r.image_path) : null, isNew = !r?.id;
    const types = [...new Set([...TYPES, ...(r ? [r.type] : [])])];
    const opt5 = (v) => `<option value="">–</option>${[1, 2, 3, 4, 5].map((i) => `<option value="${i}" ${v === i ? 'selected' : ''}>${i}</option>`).join('')}`;
    pendingDelete = null;
    openDialog(`<h2>${esc(isNew ? l.newRecipe : l.editRecipe)}</h2>
    ${isNew && !r ? `<button type="button" class="secondary importbtn" data-a="rimport">${ctx.I.link}${esc(l.importBtn)}</button>` : ''}
    ${note ? `<div class="note">${esc(note)}</div>` : ''}
    <form class="form" data-form="recipe" data-id="${r?.id ?? ''}">
      ${isNew && r?.image_path ? `<input type="hidden" name="draft_image" value="${esc(r.image_path)}">` : ''}
      <label class="field">${esc(l.fName)}<input name="name" required maxlength="120" value="${esc(r?.name ?? '')}"></label>
      <div class="cols">
        <label class="field">${esc(l.fType)}<select name="type">${types.map((k) => `<option value="${esc(k)}" ${(r?.type ?? 'Hauptspeise') === k ? 'selected' : ''}>${esc(typeLabel(k))}</option>`).join('')}</select></label>
        <label class="field">${esc(l.servings)}<input type="number" name="servings" min="1" max="50" step="1" value="${esc(r?.servings ?? 4)}"></label>
      </div>
      <div class="field">${esc(l.fImage)}
        ${img ? `<div class="imgrow"><img src="${esc(img)}" alt=""><label class="checkline"><input type="checkbox" name="noimage">${esc(l.fRemoveImage)}</label></div>` : ''}
        <input type="file" name="image" accept="image/*"></div>
      <div class="cols">
        <label class="field">${esc(l.prep)} (${esc(l.min)})<input type="number" name="prep_min" min="0" max="1440" value="${r?.prep_min ?? 0}"></label>
        <label class="field">${esc(l.cook)} (${esc(l.min)})<input type="number" name="cook_min" min="0" max="1440" value="${r?.cook_min ?? 0}"></label>
      </div>
      <div class="cols">
        <label class="field">${esc(l.effort)}<select name="effort">${opt5(r?.effort ?? null)}</select></label>
        <label class="field">${esc(l.rating)}<select name="rating">${opt5(r?.rating ?? null)}</select></label>
      </div>
      <label class="field">${esc(l.fIngredients)}<textarea name="ingredients" rows="8">${esc((r?.ingredients ?? []).map(formatIngredient).join('\n'))}</textarea></label>
      <label class="field">${esc(l.fInstructions)}<textarea name="instructions" rows="8">${esc(r?.instructions ?? '')}</textarea></label>
      <label class="field">${esc(l.fTags)}<input name="tags" maxlength="300" value="${esc((r?.tags ?? []).join(', '))}"></label>
      <label class="field">${esc(l.fSource)}<input type="url" name="source_url" maxlength="1000" value="${esc(r?.source_url ?? '')}"></label>
      <div class="btnrow">${!isNew ? `<button type="button" class="danger left" data-a="rdel" data-v="${r.id}">${esc(l.delete)}</button>` : ''}<button type="button" class="secondary" data-a="closedlg">${esc(l.cancel)}</button><button class="primary" type="submit">${esc(l.save)}</button></div>
    </form>`);
  }

  async function saveRecipe(form) {
    const fd = new FormData(form), id = form.dataset.id || null;
    const old = id ? F.recipes.find((x) => x.id === id) : null;
    const int = (k) => Math.max(0, Math.round(Number(fd.get(k)) || 0));
    const row = {
      name: String(fd.get('name')).trim(),
      type: String(fd.get('type')),
      servings: Math.max(1, Number(fd.get('servings')) || 4),
      prep_min: int('prep_min'), cook_min: int('cook_min'),
      effort: Number(fd.get('effort')) || null, rating: Number(fd.get('rating')) || null,
      tags: String(fd.get('tags') || '').split(',').map((x) => x.trim()).filter(Boolean),
      ingredients: String(fd.get('ingredients') || '').split('\n').map(parseIngredient).filter(Boolean),
      instructions: String(fd.get('instructions') || '').trim() || null,
      source_url: String(fd.get('source_url') || '').trim() || null,
      edited_by: S.me.key, // in AldenIOs bearbeitet: der Base44-Abgleich überschreibt es nicht mehr
    };
    const file = fd.get('image');
    if (!old && fd.get('draft_image')) row.image_path = String(fd.get('draft_image'));
    if (fd.get('noimage') === 'on') row.image_path = null;
    if (file && file.size) {
      try {
        const blob = await shrinkImage(file);
        const path = `u/${crypto.randomUUID()}.jpg`;
        const { error } = await sb.storage.from('recipe-images').upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        row.image_path = path;
      } catch (e) { console.error(e); toast(L().imageError); }
    }
    if (old) { const { error } = await sb.from('recipes').update(row).eq('id', id); if (error) throw error; }
    else { const { error } = await sb.from('recipes').insert({ ...row, created_by: S.me.key }); if (error) throw error; }
    await loadFood();
    toast(L().saved);
    const saved = old ? F.recipes.find((x) => x.id === id) : F.recipes.find((x) => x.name === row.name && x.created_by === S.me.key);
    if (saved) recipeDialog(saved.id); else $dlg.close();
  }

  // ---------- Import per Link ----------
  function importDialog(url = '') {
    const l = L();
    openDialog(`<h2>${esc(l.importTitle)}</h2><form class="form" data-form="rimport">
      <p class="small muted" style="margin:0">${esc(l.importHint)}</p>
      <label class="field">${esc(l.importUrl)}<input type="url" name="url" required inputmode="url" value="${esc(url)}" placeholder="https://"></label>
      <div class="btnrow"><button type="button" class="secondary" data-a="closedlg">${esc(l.cancel)}</button><button class="primary" type="submit">${esc(l.importGo)}</button></div>
    </form>`);
  }
  async function runImport(url) {
    const l = L();
    openDialog(`<h2>${esc(l.importTitle)}</h2><div class="loading"><span class="spinner"></span>${esc(l.importing)}</div>`);
    try {
      const { found, recipe } = await fnFetch('recipe-import', { url });
      const draft = { ...recipe, ingredients: (recipe.ingredients ?? []).map(parseIngredient).filter(Boolean), type: 'Hauptspeise', servings: recipe.servings || 4 };
      if (draft.image_path) await imageUrls([draft.image_path]);
      editDialog(draft, found ? l.importCheck : l.importPartial);
    } catch (e) { console.error(e); importDialog(url); toast(l.importError); }
  }
  FORMS.rimport = (form) => runImport(String(new FormData(form).get('url')).trim());

  // ---------- Aktionen ----------
  Object.assign(A, {
    rtype: (v) => { F.type = v; render(); },
    rsort: (v) => { F.sort = v; localStorage.setItem('rsort', v); render(); },
    recipe: (id) => { F.serv = null; recipeDialog(id); },
    rserv: (v) => {
      const [id, d] = v.split('|'); const r = F.recipes.find((x) => x.id === id); if (!r) return;
      const cur = F.serv?.id === id ? F.serv.n : Number(r.servings) || 4;
      F.serv = { id, n: Math.max(1, Math.min(50, cur + Number(d))) };
      const y = $dlg.scrollTop; recipeDialog(id); $dlg.scrollTop = y;
    },
    rnew: () => editDialog(null),
    rimport: () => importDialog(),
    redit: (id) => editDialog(F.recipes.find((x) => x.id === id)),
    rdel: async (id, el) => {
      if (pendingDelete !== id) { pendingDelete = id; el.textContent = L().deleteConfirm; return; }
      pendingDelete = null; $dlg.close();
      const { error } = await sb.from('recipes').delete().eq('id', id); if (error) return fail(error);
      await loadFood(); toast(L().deleted); render();
    },
  });
  FORMS.recipe = saveRecipe;

  // Suche: nur die Kacheln neu zeichnen, damit das Eingabefeld den Fokus behält
  document.addEventListener('input', (ev) => {
    if (ev.target.dataset?.input !== 'rq') return;
    F.q = ev.target.value;
    const g = document.getElementById('rgrid'); if (g) g.innerHTML = gridHtml();
  });

  return { viewFood, loadFood, addFood: () => editDialog(null), importUrl: runImport };
}
