// AldenIOs – Essen: Einkaufsliste und Wünsche
import { parseIngredient, parseNumber } from './food.js';
import { makeDict, unitIn } from './words.js';

const ST = {
  de: {
    shop: 'Einkauf', openWord: 'offen', addPh: 'Eintrag hinzufügen, z. B. „2 l Milch“', add: 'Hinzufügen',
    ownBy: (n) => `Von Hand eingetragen${n ? ` von ${n}` : ''}`, ownLegend: 'Punkt = von Hand eingetragen',
    daysLabel: 'Nur diese Tage einkaufen:', refresh: 'Aktualisieren', prevWeek: 'Vorige Woche', nextWeek: 'Nächste Woche', progress: (d, n) => `${d} von ${n} erledigt`, planned: 'Essen geplant',
    built: (n) => `${n} Zutaten aus dem Essensplan`,
    empty: 'Die Liste ist leer.', inCart: 'Im Wagen', clearDone: 'Abgehakte löschen', other: 'Sonstiges',
    item: 'Eintrag', category: 'Bereich im Laden', pantry: 'Haben wir immer da (Grundvorrat)', pantryHint: 'Kommt dann nicht mehr automatisch auf die Liste.',
    pantryTitle: 'Grundvorrat', pantryNone: 'Noch nichts im Grundvorrat.', pantryRemove: 'Aus dem Grundvorrat nehmen',
    pantryIntro: 'Was ihr immer im Haus habt. Geht etwas zur Neige, tippe auf +, dann steht es auf der Einkaufsliste.',
    pantryAddPh: 'Neuer Eintrag, z. B. „Olivenöl“', pantryToList: 'Auf die Einkaufsliste', pantryOnList: 'Steht auf der Liste',
    delete: 'Löschen', close: 'Schließen', save: 'Speichern', amount: 'Menge',
    inDe: 'Auf Deutsch', inSv: 'Auf Schwedisch', wordHint: 'Mit beiden Namen erkennt die Liste den Artikel in beiden Sprachen, fasst ihn zusammen und zeigt ihn in der eingestellten Sprache.',
    cats: { veg: 'Obst, Gemüse & Eier', bread: 'Brot & Backwaren', cool: 'Kühlregal', sweets: 'Süßes & Knabber', breakfast: 'Müsli, Kaffee & Tee', staples: 'Mehl, Nudeln & Reis', deli: 'Käse & Wurst', meat: 'Fleisch & Fisch', pantry: 'Gewürze & Vorrat', drug: 'Drogerie', home: 'Haushalt', drinks: 'Getränke', frozen: 'Tiefkühl', other: 'Sonstiges' },
    wishes: 'Wünsche', wishPh: 'Was wünschst du dir? Gericht oder Einkauf …', wishEmpty: 'Keine offenen Wünsche.', toCal: 'In den Kalender', toShop: 'Auf die Einkaufsliste',
    wishShopped: 'Auf der Einkaufsliste', wishDay: 'An welchem Tag?', next: 'Weiter', cancel: 'Abbrechen', today: 'Heute', tomorrow: 'Morgen', by: 'von',
  },
  sv: {
    shop: 'Inköp', openWord: 'kvar', addPh: 'Lägg till, t.ex. ”2 l mjölk”', add: 'Lägg till',
    ownBy: (n) => `Tillagd för hand${n ? ` av ${n}` : ''}`, ownLegend: 'Prick = tillagd för hand',
    daysLabel: 'Handla bara för dessa dagar:', refresh: 'Uppdatera', prevWeek: 'Förra veckan', nextWeek: 'Nästa vecka', progress: (d, n) => `${d} av ${n} klart`, planned: 'Mat planerad',
    built: (n) => `${n} ingredienser från matplanen`,
    empty: 'Listan är tom.', inCart: 'I vagnen', clearDone: 'Ta bort avbockade', other: 'Övrigt',
    item: 'Post', category: 'Avdelning i butiken', pantry: 'Har vi alltid hemma (basvara)', pantryHint: 'Hamnar då inte längre automatiskt på listan.',
    pantryTitle: 'Basvaror', pantryNone: 'Inga basvaror än.', pantryRemove: 'Ta bort från basvaror',
    pantryIntro: 'Det ni alltid har hemma. Håller något på att ta slut, tryck på + så hamnar det på inköpslistan.',
    pantryAddPh: 'Ny basvara, t.ex. ”olivolja”', pantryToList: 'Till inköpslistan', pantryOnList: 'Står på listan',
    delete: 'Ta bort', close: 'Stäng', save: 'Spara', amount: 'Mängd',
    inDe: 'På tyska', inSv: 'På svenska', wordHint: 'Med båda namnen känner listan igen varan på båda språken, slår ihop den och visar den på valt språk.',
    cats: { veg: 'Frukt, grönt & ägg', bread: 'Bröd & bageri', cool: 'Kyl & mejeri', sweets: 'Godis & snacks', breakfast: 'Flingor, kaffe & te', staples: 'Mjöl, pasta & ris', deli: 'Ost & chark', meat: 'Kött & fisk', pantry: 'Kryddor & skafferi', drug: 'Hygien', home: 'Hushåll', drinks: 'Dryck', frozen: 'Fryst', other: 'Övrigt' },
    wishes: 'Önskemål', wishPh: 'Vad önskar du dig? Rätt eller inköp …', wishEmpty: 'Inga öppna önskemål.', toCal: 'Till kalendern', toShop: 'Till inköpslistan',
    wishShopped: 'På inköpslistan', wishDay: 'Vilken dag?', next: 'Vidare', cancel: 'Avbryt', today: 'Idag', tomorrow: 'Imorgon', by: 'från',
  },
};
// Reihenfolge = Weg durch Mattis Lieblingsladen
const CATS = ['veg', 'bread', 'cool', 'sweets', 'breakfast', 'staples', 'deli', 'meat', 'pantry', 'drug', 'home', 'drinks', 'frozen', 'other'];

// Erste Einordnung nach Stichwörtern (Deutsch + Schwedisch); was man selbst zuordnet, merkt sich AldenIOs
const GUESS = [
  ['frozen', /tiefkühl|tk-|fryst|glass\b|eis\b|fiskpinn|fischstäbchen|pommes|erbsen tk/],
  ['drug', /zahnpasta|tandkräm|zahnbürste|tandborste|shampoo|duschgel|seife|tvål|deo|sonnencreme|windel|blöj|feuchttücher|våtservett|binden|tampon|rasier|watte|pflaster|plåster/],
  ['home', /papier|spül|disk|tvätt|wasch|müllbeutel|soppåse|fryspåse|påsar|alufolie|folie|toalett|klopapier|küchenrolle|hushållspapper|batteri|schwamm|svamp till|reiniger|rengöring|kerze|ljus\b/],
  ['pantry', /tomatenmark|tomatpuré|passata|krossade|gehackte tomaten|dose|burk|konserv|kokosmilch|kokosmjölk/],
  ['breakfast', /müsli|musli|granola|haferflocken|havregryn|cornflakes|flingor|kaffee|kaffe|tee\b|te\b|kakao|marmelade|sylt|honig|honung|nutella|erdnussbutter|jordnötssmör/],
  ['sweets', /schokolade|choklad|chips|gummi|bonbon|godis|kekse|keks|kex|knabber|snack|popcorn|salzstangen|nüsse|nötter|erdnüsse|jordnötter|lakritz|praline/],
  ['deli', /käse|ost\b|ost$|parmesan|mozzarella|feta|halloumi|gouda|cheddar|wurst|korv|salami|chorizo|schinken|skinka|aufschnitt|pålägg|leberwurst/],
  ['drinks', /wein(?!trauben)|vin\b|rotwein(?!trauben)|bier|saft|juice|wasser|vatten|cola|limo|läsk|sprudel|gin|tonic|sirup/],
  ['veg', /eier|ei\b|ägg|tomat|zwiebel|lök|kartoffel|potatis|paprika(?!pulver)|gurk|apfel|äpple|zitron|citron|lime|salat|sallad|knoblauch|vitlök|möhre|karotte|morot|banan|zucchini|squash|brokkoli|broccoli|spinat|spenat|pilz|champignon|svamp|pfifferling|kantarell|lauch|purjo|sellerie|selleri|avocado|ingwer|ingefära|petersilie|persilja|basilikum|basilika|dill|koriander|schnittlauch|gräslök|kürbis|pumpa|aubergine|orange|apelsin|beere|bär|trauben|druvor|rucola|kohl|kål|mais|majs|frühlingszwiebel|salladslök|chili|rote bete|rödbet|obst|frukt|gemüse/],
  ['cool', /milch|mjölk|joghurt|yoghurt|quark|kvarg|sahne|grädde|butter|smör|crème|creme|schmand|frischkäse|färskost|filmjölk|tofu|hummus|margarine/],
  ['meat', /fleisch|kött|hack|färs|hähnchen|huhn|kyckling|pute|kalkon|rind|nöt|schwein|fläsk|lachs|lax|fisch|fisk|garnel|räkor|thunfisch|tonfisk|bacon|speck|filet|filé/],
  ['bread', /brot|bröd|brötchen|fralla|baguette|ciabatta|toast|tortilla|wrap|pita|knäcke|bulle|kuchen|kaka/],
  ['staples', /mehl|mjöl|zucker|socker|reis|ris\b|pasta|nudel|spaghetti|penne|fusilli|lasagne|gnocchi|couscous|bulgur|linsen|linser|quinoa|polenta|backpulver|bakpulver|hefe|jäst|vanille|maizena|stärke|grieß|semmelbrösel|ströbröd/],
  ['pantry', /öl\b|olivenöl|olivolja|olja|essig|vinäger|brühe|buljong|fond|salz|salt|pfeffer|peppar|gewürz|krydda|paprikapulver|curry|zimt|kanel|senf|senap|ketchup|soja|mayonnaise|majonnäs|bohnen|bönor|kichererbsen|kikärt|mandel|oliven/],
];
const normName = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const UNIT_ALIAS = { stück: 'st', stk: 'st', st: 'st', 'st.': 'st', msk: 'el', el: 'el', tsk: 'tl', tl: 'tl', liter: 'l' };
const normUnit = (u) => { const v = normName(u); return UNIT_ALIAS[v] ?? v; };

export function setupShop(ctx, food) {
  const { S, sb, A, FORMS, esc, openDialog, render, fail, toast, today, fmt, addDays, $dlg } = ctx;
  const L = () => ST[S.lang] ?? ST.de;
  const SH = (S.shop = { items: [], wishes: [], pantry: [], cats: {}, words: [], days: [], week: 0, loaded: false, fresh: false, error: false });
  let dict = makeDict();
  const keyOf = (name) => dict.keyOf(name);
  const nameOf = (name) => dict.display(name, S.lang);

  async function loadShop() {
    if (!ctx.online()) { SH.error = !SH.loaded; return false; }
    const [it, w, st] = await Promise.all([
      sb.from('shopping_items').select('*').order('created_at'),
      sb.from('wishes').select('*').eq('done', false).order('created_at', { ascending: false }),
      sb.from('settings').select('*').in('key', ['shop_pantry', 'shop_categories', 'shop_words', 'shop_days']),
    ]);
    const err = it.error || w.error || st.error;
    if (err) { SH.error = !SH.loaded; return ctx.loadFail(err); }
    SH.error = false; SH.loaded = true; SH.fresh = true; SH.items = it.data; SH.wishes = w.data;
    for (const x of st.data ?? []) {
      if (x.key === 'shop_pantry') SH.pantry = Array.isArray(x.value) ? x.value : [];
      if (x.key === 'shop_categories') SH.cats = x.value && typeof x.value === 'object' ? x.value : {};
      if (x.key === 'shop_words') SH.words = Array.isArray(x.value) ? x.value : [];
      if (x.key === 'shop_days') SH.days = Array.isArray(x.value) ? x.value.filter((d) => d >= today()) : [];
    }
    dict = makeDict(SH.words);
    return true;
  }
  // Letzten Stand vom Gerät übernehmen
  function restore(o) { Object.assign(SH, o); dict = makeDict(SH.words); }
  const saveSetting = async (key, value) => { const { error } = await sb.from('settings').upsert({ key, value }); if (error) throw error; };
  function catOf(item) {
    if (item.category && CATS.includes(item.category)) return item.category;
    const k = keyOf(item.name), n = normName(item.name);
    for (const c of [SH.cats[k], SH.cats[n], dict.catOf(item.name)]) if (CATS.includes(c)) return c;
    const de = normName(dict.display(item.name, 'de'));
    for (const [c, re] of GUESS) if (re.test(n) || re.test(de)) return c;
    return 'other';
  }
  const pantryKeys = () => new Set(SH.pantry.map(keyOf));
  const amountText = (x) => [x.amount, unitIn(x.unit, S.lang)].filter(Boolean).join(' ');

  // ---------- Einkaufsliste ----------
  // Gleiche Artikel (auch Eier und Ägg) stehen in einer Zeile, Mengen werden zusammengezählt
  function sumAmounts(xs) {
    const per = new Map(), texts = [];
    for (const x of xs) {
      const v = parseNumber(x.amount), u = x.unit || '';
      if (v != null) { const c = per.get(normUnit(u)) ?? { v: 0, u }; c.v += v; per.set(normUnit(u), c); }
      else if (x.amount || x.unit) texts.push(amountText(x));
    }
    const loc = ctx.t().locale;
    return [...[...per.values()].map((c) => [c.v.toLocaleString(loc, { maximumFractionDigits: 2 }), unitIn(c.u, S.lang)].filter(Boolean).join(' ')), ...texts].join(' + ');
  }
  function groupItems(xs) {
    const m = new Map();
    for (const x of xs) { const k = keyOf(x.name); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return [...m.values()].map((g) => ({ ids: g.map((x) => x.id), first: g[0], name: nameOf(g[0].name), amount: g.length > 1 ? sumAmounts(g) : amountText(g[0]), checked: g[0].checked, wish: g.some((x) => x.source === 'wish'), own: g.find((x) => x.source === 'manual') }));
  }
  function itemRow(g) {
    const v = g.ids.join(',');
    return `<div class="sitem ${g.checked ? 'done' : ''}">
      <button class="check" data-a="stoggle" data-v="${v}" aria-pressed="${g.checked}" aria-label="${esc(g.name)}"><span>${g.checked ? ctx.I.check(14) : ''}</span></button>
      <button class="sbody" data-a="sitem" data-v="${v}">${g.own ? `<span class="sown ${esc(g.own.created_by || '')}" title="${esc(L().ownBy(ctx.memberName(g.own.created_by)))}" aria-label="${esc(L().ownBy(ctx.memberName(g.own.created_by)))}"></span>` : ''}<span class="sname">${esc(g.name)}</span>${g.amount ? `<span class="samt">${esc(g.amount)}</span>` : ''}${g.wish ? `<span class="tag swish">♥</span>` : ''}</button>
    </div>`;
  }
  function listHtml() {
    const l = L();
    if (SH.error) return `<div class="err">${esc(food.L().loadError)}</div>`;
    if (!SH.loaded) return '<div class="muted">…</div>';
    if (!SH.items.length) return `<div class="empty">${esc(l.empty)}</div>`;
    const open = groupItems(SH.items.filter((x) => !x.checked)), done = groupItems(SH.items.filter((x) => x.checked));
    const groups = CATS.map((c) => [c, open.filter((g) => catOf(g.first) === c).sort((a, b) => a.name.localeCompare(b.name))]).filter(([, xs]) => xs.length);
    const legend = open.some((g) => g.own) ? `<div class="small muted slegend"><span class="sown"></span>${esc(l.ownLegend)}</div>` : '';
    return legend + groups.map(([c, xs]) => `<section class="card sgroup"><h3>${esc(l.cats[c])}</h3>${xs.map(itemRow).join('')}</section>`).join('')
      + (done.length ? `<section class="card sgroup sdone"><div class="chead"><h3>${esc(l.inCart)} · ${done.length}</h3><button class="link" data-a="sclear">${esc(l.clearDone)}</button></div>${done.map(itemRow).join('')}</section>` : '');
  }
  function viewShop() {
    const l = L(), open = groupItems(SH.items.filter((x) => !x.checked)).length;
    return {
      head: `<div class="hmain"><div><div class="hsub">${open} ${esc(l.openWord)}</div><h1>${esc(l.shop)}</h1></div></div>${food.foodSeg()}`,
      lift: `<form class="sadd card" data-form="shopadd"><input name="q" class="sinput" placeholder="${esc(l.addPh)}" aria-label="${esc(l.addPh)}" autocomplete="off" maxlength="120"><button class="primary" type="submit" aria-label="${esc(l.add)}">${ctx.I.plus}</button></form>`,
      body: `<section class="shop">
        ${daysHtml()}
        ${progressHtml()}
        <div class="toolbar"><button class="secondary" data-a="srefresh">${ctx.I.tabCal}${esc(l.refresh)}</button><button class="link" data-a="spantry">${esc(l.pantryTitle)} (${SH.pantry.length})</button></div>
        <div id="slist" class="slist">${listHtml()}</div>
      </section>`,
    };
  }
  const redrawList = () => { const el = document.getElementById('slist'); if (el) el.innerHTML = listHtml(); else render(); };

  async function addItem(text, source = 'manual') {
    const p = parseIngredient(text); if (!p) return;
    const { data, error } = await sb.from('shopping_items').insert({ name: p.name, amount: p.amount, unit: p.unit, source, created_by: S.me.key }).select().single();
    if (error) throw error;
    SH.items.push(data);
  }
  FORMS.shopadd = async (form) => {
    const input = form.querySelector('[name=q]'), v = input.value.trim(); if (!v) return;
    await addItem(v); input.value = ''; render();
    document.querySelector('.sinput')?.focus();
  };

  // Tage für den Einkauf: angewählte Tage bringen ihre Zutaten auf die Liste
  const weekStart = () => addDays(today(), 7 * SH.week);
  function daysHtml() {
    const l = L(), loc = ctx.t().locale, d0 = weekStart();
    const days = Array.from({ length: 7 }, (_, i) => addDays(d0, i));
    const f = (d, o) => new Date(`${d}T12:00:00`).toLocaleDateString(loc, o);
    return `<div class="sdayshead"><span class="small muted">${esc(l.daysLabel)}</span>
      <span class="sweek"><button class="iconbtn" data-a="sweek" data-v="-1" ${SH.week <= 0 ? 'disabled' : ''} aria-label="${esc(l.prevWeek)}">‹</button><span class="small">${esc(f(days[0], { day: 'numeric', month: 'short' }))} – ${esc(f(days[6], { day: 'numeric', month: 'short' }))}</span><button class="iconbtn" data-a="sweek" data-v="1" aria-label="${esc(l.nextWeek)}">›</button></span></div>
      <div class="sdays">${days.map((d) => {
        const on = SH.days.includes(d), m = ctx.mealOn(d), has = !!m?.dishes?.length;
        const title = has ? m.dishes.map((x) => x.name).join(', ') : '';
        return `<button class="sday ${on ? 'on' : ''}" data-a="sday" data-v="${d}" aria-pressed="${on}" title="${esc(title)}"><span class="sdw">${esc(f(d, { weekday: 'short' }).replace('.', ''))}</span><b>${esc(f(d, { day: 'numeric' }).replace('.', ''))}</b><span class="sdm">${esc(f(d, { month: 'short' }).replace('.', ''))}</span><i class="${has ? 'dot' : ''}" ${has ? `aria-label="${esc(l.planned)}"` : ''}></i></button>`;
      }).join('')}</div>`;
  }
  function progressHtml() {
    const g = groupItems(SH.items), n = g.length, d = g.filter((x) => x.checked).length;
    if (!n) return '';
    return `<div class="sprog"><div class="small muted"><span>${esc(L().progress(d, n))}</span><span>${Math.round((100 * d) / n)} %</span></div><div class="bar"><span style="width:${(100 * d) / n}%"></span></div></div>`;
  }
  let building = null;
  async function rebuildPlan() {
    // Nacheinander, falls schnell mehrere Tage angetippt werden
    const run = (building ?? Promise.resolve()).then(() => buildFromDays([...SH.days]));
    building = run.catch(() => {}); return run;
  }
  async function buildFromDays(dates) {
    let data = [];
    if (dates.length) {
      const r = await sb.from('meal_dishes').select('date,recipe:recipes(ingredients)').in('date', dates).not('recipe_id', 'is', null);
      if (r.error) throw r.error; data = r.data;
    }
    const pantry = pantryKeys();
    const sum = new Map();
    for (const d of data) for (const i of d.recipe?.ingredients ?? []) {
      const n = normName(i.name); if (!n || pantry.has(keyOf(i.name))) continue;
      const key = `${keyOf(i.name)}|${normUnit(i.unit)}`;
      const cur = sum.get(key) ?? { name: i.name.trim(), unit: i.unit || null, nums: 0, texts: [], any: false };
      const v = parseNumber(i.amount);
      if (v != null) { cur.nums += v; cur.any = true; } else if (i.amount) cur.texts.push(i.amount);
      sum.set(key, cur);
    }
    const loc = ctx.t().locale;
    const rows = [...sum.entries()].map(([key, x]) => ({
      key, name: x.name, unit: x.unit,
      amount: [x.any ? x.nums.toLocaleString(loc, { maximumFractionDigits: 2 }) : null, ...x.texts].filter(Boolean).join(' + ') || null,
    }));
    // Neu aufbauen: alte Einträge aus dem Plan ersetzen, abgehakte bleiben abgehakt, eigene Einträge bleiben unberührt
    const old = SH.items.filter((x) => x.source === 'plan');
    const wasChecked = new Set(old.filter((x) => x.checked).map((x) => `${keyOf(x.name)}|${normUnit(x.unit)}`));
    if (old.length) { const { error: e1 } = await sb.from('shopping_items').delete().in('id', old.map((x) => x.id)); if (e1) throw e1; }
    if (rows.length) {
      const { error: e2 } = await sb.from('shopping_items').insert(rows.map((r) => ({ name: r.name, amount: r.amount, unit: r.unit, source: 'plan', checked: wasChecked.has(r.key), created_by: S.me.key })));
      if (e2) throw e2;
    }
    await loadShop(); render();
  }
  ctx.onMealSaved = (date) => { if (SH.loaded && SH.days.includes(date)) rebuildPlan().catch(fail); };

  function itemDialog(v) {
    const ids = String(v).split(','), xs = ids.map((id) => SH.items.find((k) => k.id === id)).filter(Boolean); if (!xs.length) return;
    const x = xs[0], l = L(), cur = catOf(x), inPantry = pantryKeys().has(keyOf(x.name));
    const name = nameOf(x.name), amount = xs.length > 1 ? sumAmounts(xs) : amountText(x);
    const both = dict.both(x.name) ?? (S.lang === 'sv' ? { de: '', sv: x.name } : { de: x.name, sv: '' });
    openDialog(`<h2>${esc(name)}</h2><form class="form" data-form="shopitem" data-ids="${esc(ids.join(','))}">
      <div class="cols"><label class="field">${esc(l.inDe)}<input name="de" maxlength="120" value="${esc(both.de)}"></label><label class="field">${esc(l.inSv)}<input name="sv" maxlength="120" value="${esc(both.sv)}"></label></div>
      <div class="small muted" style="margin-top:-6px">${esc(l.wordHint)}</div>
      <label class="field">${esc(l.amount)}<input name="amount" maxlength="60" value="${esc(amount)}"></label>
      <div class="field">${esc(l.category)}<div class="quick">${CATS.map((c) => `<label class="catpick"><input type="radio" name="cat" value="${c}" ${c === cur ? 'checked' : ''}><span>${esc(l.cats[c])}</span></label>`).join('')}</div></div>
      <label class="checkline"><input type="checkbox" name="pantry" ${inPantry ? 'checked' : ''}>${esc(l.pantry)}</label>
      <div class="small muted">${esc(l.pantryHint)}</div>
      <div class="btnrow"><button type="button" class="danger left" data-a="sdel" data-v="${esc(ids.join(','))}">${esc(l.delete)}</button><button type="button" class="secondary" data-a="closedlg">${esc(l.close)}</button><button class="primary" type="submit">${esc(l.save)}</button></div></form>`);
  }
  FORMS.shopitem = async (form) => {
    const fd = new FormData(form), ids = form.dataset.ids.split(','), x = SH.items.find((k) => k.id === ids[0]); if (!x) return;
    const de = String(fd.get('de') || '').trim(), sv = String(fd.get('sv') || '').trim();
    if (!de && !sv) return;
    const before = dict.both(x.name);
    // Neue oder geänderte Übersetzung merken
    if ((de && sv) && (!before || before.de !== de || before.sv !== sv)) {
      const same = (w) => [w.de, w.sv].some((f) => [de, sv, before?.own ? before.de : null, before?.own ? before.sv : null].filter(Boolean).map(normName).includes(normName(f)));
      SH.words = [...SH.words.filter((w) => !same(w)), { de, sv }];
      dict = makeDict(SH.words);
      await saveSetting('shop_words', SH.words);
    }
    const name = (S.lang === 'sv' ? sv || de : de || sv);
    const rawAmt = String(fd.get('amount') || '').trim(), amt = parseIngredient(`${rawAmt} x`);
    const cat = String(fd.get('cat') || 'other');
    const row = { name, amount: amt?.amount ?? null, unit: amt?.unit ?? null, category: cat };
    if (!rawAmt) { row.amount = null; row.unit = null; }
    else if (!amt?.amount || /\+/.test(rawAmt)) { row.amount = rawAmt; row.unit = null; }
    const { error } = await sb.from('shopping_items').update(row).eq('id', x.id); if (error) throw error;
    Object.assign(x, row);
    // Zusammengefasste Zeilen werden zu einem Eintrag
    const rest = ids.slice(1);
    if (rest.length) { const { error: e2 } = await sb.from('shopping_items').delete().in('id', rest); if (e2) throw e2; SH.items = SH.items.filter((k) => !rest.includes(k.id)); }
    // Bereich und Grundvorrat für diesen Artikel merken
    const k = keyOf(name);
    if (SH.cats[k] !== cat) { SH.cats = { ...SH.cats, [k]: cat }; await saveSetting('shop_categories', SH.cats); }
    const inPantry = pantryKeys().has(k), want = fd.get('pantry') === 'on';
    if (want !== inPantry) { SH.pantry = want ? [...SH.pantry, name] : SH.pantry.filter((p) => keyOf(p) !== k); await saveSetting('shop_pantry', SH.pantry); }
    $dlg.close(); render();
  };
  // Grundvorrat: kommt nicht automatisch auf die Liste, lässt sich aber mit einem Tipp draufsetzen
  const openKeys = () => new Set(SH.items.filter((x) => !x.checked).map((x) => keyOf(x.name)));
  function pantryDialog(focus = false) {
    const l = L(), onList = openKeys();
    const rows = SH.pantry.map((p, i) => ({ p, i, name: nameOf(p) })).sort((a, b) => a.name.localeCompare(b.name));
    openDialog(`<h2>${esc(l.pantryTitle)}</h2><p class="small muted" style="margin-top:-6px">${esc(l.pantryIntro)}</p>
      <form class="sadd padd" data-form="pantryadd"><input name="q" class="pinput" placeholder="${esc(l.pantryAddPh)}" aria-label="${esc(l.pantryAddPh)}" autocomplete="off" maxlength="120"><button class="primary" type="submit" aria-label="${esc(l.add)}">${ctx.I.plus}</button></form>
      <div class="plist">${rows.length ? rows.map(({ p, i, name }) => {
        const on = onList.has(keyOf(p));
        return `<div class="prow"><span class="pname">${esc(name)}</span>${on
          ? `<span class="pon small">✓ ${esc(l.pantryOnList)}</span>`
          : `<button type="button" class="secondary pplus" data-a="spantryshop" data-v="${i}" aria-label="${esc(l.pantryToList)}: ${esc(name)}">${ctx.I.plus}</button>`}<button type="button" class="iconbtn" data-a="sunpantry" data-v="${i}" aria-label="${esc(l.pantryRemove)}: ${esc(name)}">×</button></div>`;
      }).join('') : `<div class="muted">${esc(l.pantryNone)}</div>`}</div>
      <div class="btnrow"><button class="secondary" data-a="closedlg">${esc(l.close)}</button></div>`);
    // Kein Tastatur-Aufklappen beim Öffnen und nach einem Tipp auf +, nur nach dem Hinzufügen weiterschreiben
    if (focus) $dlg.querySelector('.pinput')?.focus(); else document.activeElement?.blur();
  }
  FORMS.pantryadd = async (form) => {
    const v = form.querySelector('[name=q]').value.trim(); if (!v) return;
    const name = parseIngredient(v)?.name || v;
    if (!pantryKeys().has(keyOf(name))) { SH.pantry = [...SH.pantry, name]; await saveSetting('shop_pantry', SH.pantry); }
    pantryDialog(true); render();
  };

  // ---------- Wünsche ----------
  function wishesHtml() {
    const l = L();
    if (!SH.loaded) return '<div class="muted">…</div>';
    if (!SH.wishes.length) return `<div class="empty">${esc(l.wishEmpty)}</div>`;
    return SH.wishes.map((w) => `<div class="card wish">
      <div class="wtext"><b>${esc(w.text)}</b>${w.created_by ? `<span class="small muted">${esc(l.by)} ${esc(ctx.memberName(w.created_by))}</span>` : ''}</div>
      <div class="wact"><button class="secondary" data-a="wcal" data-v="${w.id}">${ctx.I.tabCal}<span>${esc(l.toCal)}</span></button><button class="secondary" data-a="wshop" data-v="${w.id}">${ctx.I.plus}<span>${esc(l.toShop)}</span></button><button class="iconbtn" data-a="wdel" data-v="${w.id}" aria-label="${esc(l.delete)}">×</button></div>
    </div>`).join('');
  }
  function viewWishes() {
    const l = L();
    return {
      head: `<div class="hmain"><div><div class="hsub">${SH.wishes.length} ${esc(L().openWord)}</div><h1>${esc(l.wishes)}</h1></div></div>${food.foodSeg()}`,
      lift: `<form class="sadd card" data-form="wishadd"><input name="q" class="winput" placeholder="${esc(l.wishPh)}" aria-label="${esc(l.wishPh)}" autocomplete="off" maxlength="200"><button class="primary" type="submit" aria-label="${esc(l.add)}">${ctx.I.plus}</button></form>`,
      body: `<section class="wishes">${wishesHtml()}</section>`,
    };
  }
  FORMS.wishadd = async (form) => {
    const input = form.querySelector('[name=q]'), text = input.value.trim(); if (!text) return;
    const { data, error } = await sb.from('wishes').insert({ text, created_by: S.me.key }).select().single();
    if (error) throw error;
    SH.wishes.unshift(data); input.value = ''; render(); document.querySelector('.winput')?.focus();
  };
  const dropWish = (id) => { SH.wishes = SH.wishes.filter((w) => w.id !== id); };
  ctx.onWishDone = (id) => dropWish(id);
  function wishDayDialog(w) {
    const l = L(), d0 = today();
    openDialog(`<h2>${esc(l.wishDay)}</h2><p class="muted" style="margin-top:-6px">${esc(w.text)}</p><form class="form" data-form="wishday" data-id="${w.id}">
      <div class="quick"><button type="button" data-a="wpick" data-v="${d0}">${esc(l.today)}</button><button type="button" data-a="wpick" data-v="${addDays(d0, 1)}">${esc(l.tomorrow)}</button></div>
      <label class="field"><input type="date" name="date" required value="${addDays(d0, 1)}"></label>
      <div class="btnrow"><button type="button" class="secondary" data-a="closedlg">${esc(l.cancel)}</button><button class="primary" type="submit">${esc(l.next)}</button></div></form>`);
  }
  async function wishToDay(id, date) {
    const w = SH.wishes.find((k) => k.id === id); if (!w) return;
    if (!food.F.loaded) await food.loadFood();
    // Gibt es ein Rezept mit diesem Namen? Dann das Rezept nehmen, sonst den Wunsch als Gericht ohne Rezept
    const n = normName(w.text), r = food.F.recipes.find((x) => normName(x.name) === n) ?? food.F.recipes.find((x) => n.length > 3 && normName(x.name).includes(n));
    await food.mealDialog(date, r?.id, r ? { wishId: id } : { label: w.text, wishId: id });
  }
  FORMS.wishday = (form) => wishToDay(form.dataset.id, String(new FormData(form).get('date')));

  // ---------- Aktionen ----------
  Object.assign(A, {
    stoggle: async (v) => {
      const xs = String(v).split(',').map((id) => SH.items.find((k) => k.id === id)).filter(Boolean); if (!xs.length) return;
      const to = !xs[0].checked; xs.forEach((x) => { x.checked = to; }); redrawList();
      const { error } = await sb.from('shopping_items').update({ checked: to }).in('id', xs.map((x) => x.id));
      if (error) { xs.forEach((x) => { x.checked = !to; }); redrawList(); fail(error); }
    },
    sitem: (v) => itemDialog(v),
    sdel: async (v) => { const ids = String(v).split(','); $dlg.close(); const { error } = await sb.from('shopping_items').delete().in('id', ids); if (error) return fail(error); SH.items = SH.items.filter((x) => !ids.includes(x.id)); render(); },
    sclear: async () => {
      const ids = SH.items.filter((x) => x.checked).map((x) => x.id); if (!ids.length) return;
      const { error } = await sb.from('shopping_items').delete().in('id', ids); if (error) return fail(error);
      SH.items = SH.items.filter((x) => !x.checked); render();
    },
    sday: async (d) => {
      SH.days = SH.days.includes(d) ? SH.days.filter((x) => x !== d) : [...SH.days, d].sort();
      render();
      await saveSetting('shop_days', SH.days);
      await rebuildPlan();
    },
    sweek: async (v) => {
      SH.week = Math.max(0, SH.week + Number(v)); const d0 = weekStart();
      if (!ctx.mealOn(d0) || !ctx.mealOn(addDays(d0, 6))) await ctx.loadMeals(d0, addDays(d0, 6));
      render();
    },
    srefresh: async () => { await ctx.loadMeals(weekStart(), addDays(weekStart(), 6)); await rebuildPlan(); toast(L().built(SH.items.filter((x) => x.source === 'plan').length)); },
    spantry: () => pantryDialog(),
    spantryshop: async (i) => {
      const p = SH.pantry[Number(i)]; if (!p) return;
      if (!openKeys().has(keyOf(p))) await addItem(p);
      pantryDialog(); render();
    },
    sunpantry: async (i) => { SH.pantry = SH.pantry.filter((_, k) => k !== Number(i)); await saveSetting('shop_pantry', SH.pantry); pantryDialog(); render(); },
    wcal: (id) => { const w = SH.wishes.find((k) => k.id === id); if (w) wishDayDialog(w); },
    wpick: (d) => wishToDay($dlg.querySelector('form[data-form=wishday]')?.dataset.id, d),
    wshop: async (id) => {
      const w = SH.wishes.find((k) => k.id === id); if (!w) return;
      await addItem(w.text, 'wish');
      const { error } = await sb.from('wishes').update({ done: true }).eq('id', id); if (error) return fail(error);
      dropWish(id); toast(L().wishShopped); render();
    },
    wdel: async (id) => { const { error } = await sb.from('wishes').update({ done: true }).eq('id', id); if (error) return fail(error); dropWish(id); render(); },
  });

  return {
    loadShop, restore,
    view: () => (food.F.sub === 'wish' ? viewWishes() : viewShop()),
    focusAdd: () => document.querySelector(food.F.sub === 'wish' ? '.winput' : '.sinput')?.focus(),
  };
}
