// AldenIOs – Rezept von einer Webseite übernehmen
// Liest die maschinenlesbare Rezeptbeschreibung (schema.org/Recipe als JSON-LD), die fast alle
// Rezeptseiten enthalten (Chefkoch, ICA, Köket, Arla, Lecker …). Das Bild wird in den privaten
// Bildspeicher kopiert. Gespeichert wird hier nichts: die App zeigt das Ergebnis zum Prüfen an.
import { cors, json, memberKey } from "../_shared/common.ts";

const UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
const MAX_HTML = 4_000_000, MAX_IMG = 15_000_000;

// Nur öffentliche Webadressen, keine internen Ziele
function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (!["http:", "https:"].includes(u.protocol)) return null;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".")) return null;
    if (/^(\d+\.){3}\d+$/.test(h) || h.includes(":")) return null; // keine nackten IP-Adressen
    return u;
  } catch { return null; }
}

async function fetchCapped(url: URL, max: number, accept: string) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12_000);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "de,sv;q=0.9,en;q=0.8" }, redirect: "follow", signal: ctl.signal });
    if (!r.ok || !r.body) throw new Error("Seite antwortet nicht (" + r.status + ")");
    const reader = r.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) { await reader.cancel(); throw new Error("Datei zu groß"); }
      chunks.push(value);
    }
    const buf = new Uint8Array(size);
    let o = 0;
    for (const c of chunks) { buf.set(c, o); o += c.length; }
    return { buf, type: (r.headers.get("content-type") || "").split(";")[0].trim(), finalUrl: r.url };
  } finally { clearTimeout(timer); }
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", aring: "å", Aring: "Å", eacute: "é", frac12: "½", frac14: "¼", frac34: "¾", deg: "°", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
function clean(s: unknown): string {
  if (s == null) return "";
  return String(s)
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+\d*);/gi, (m, n) => ENT[n] ?? m)
    .replace(/[ \t\u00a0]+/g, " ").replace(/\n\s*\n\s*\n+/g, "\n\n").trim();
}

const isType = (o: any, t: string) => o && (o["@type"] === t || (Array.isArray(o["@type"]) && o["@type"].includes(t)));
function findRecipe(node: any, depth = 0): any {
  if (!node || typeof node !== "object" || depth > 8) return null;
  if (Array.isArray(node)) { for (const x of node) { const r = findRecipe(x, depth + 1); if (r) return r; } return null; }
  if (isType(node, "Recipe")) return node;
  for (const k of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement"]) {
    const r = findRecipe(node[k], depth + 1); if (r) return r;
  }
  return null;
}

// ISO-8601-Dauer ("PT1H30M") → Minuten
function minutes(d: unknown): number {
  const m = String(d ?? "").match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m) return 0;
  return (Number(m[1] || 0) * 1440) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}
function servings(y: unknown): number | null {
  const v = Array.isArray(y) ? y.find((x) => /\d/.test(String(x))) ?? y[0] : y;
  const m = String(v ?? "").match(/\d+/);
  return m ? Math.min(50, Math.max(1, Number(m[0]))) : null;
}
function imageUrl(img: any): string | null {
  if (!img) return null;
  if (typeof img === "string") return img;
  if (Array.isArray(img)) { for (const x of img) { const u = imageUrl(x); if (u) return u; } return null; }
  return img.url ?? img.contentUrl ?? img["@id"] ?? null;
}
function steps(ins: any): string[] {
  if (!ins) return [];
  if (typeof ins === "string") return clean(ins).split(/\n+/).map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(ins)) return ins.flatMap(steps);
  if (isType(ins, "HowToSection")) { const head = clean(ins.name); const inner = steps(ins.itemListElement); return head ? [`${head}:`, ...inner] : inner; }
  if (ins.text || ins.name) return [clean(ins.text ?? ins.name)].filter(Boolean);
  if (ins.itemListElement) return steps(ins.itemListElement);
  return [];
}
// Schritte nummerieren, außer sie sind schon nummeriert; Abschnittsüberschriften ("Teig:") bleiben ohne Nummer
function numbered(st: string[]): string {
  if (st.length < 2 || st.some((s) => /^\d+[.)]/.test(s))) return st.join("\n\n");
  let n = 0;
  return st.map((s) => (s.endsWith(":") ? s : `${++n}. ${s}`)).join("\n\n");
}
const list = (v: unknown) => (Array.isArray(v) ? v : String(v ?? "").split(",")).map((x) => clean(x)).filter(Boolean);
const meta = (html: string, prop: string) => {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag ? clean(tag.match(/content=["']([^"']*)["']/i)?.[1]) : "";
};

async function storeImage(src: string, base: string): Promise<string | null> {
  const u = safeUrl(new URL(src, base).href);
  if (!u) return null;
  try {
    const { buf, type } = await fetchCapped(u, MAX_IMG, "image/*");
    const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : type === "image/jpeg" || type === "image/jpg" ? "jpg" : null;
    if (!ext) return null;
    const path = `u/${crypto.randomUUID()}.${ext}`;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const up = await fetch(`${Deno.env.get("SUPABASE_URL")}/storage/v1/object/recipe-images/${path}`, {
      method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": ext === "jpg" ? "image/jpeg" : `image/${ext}` }, body: buf,
    });
    return up.ok ? path : null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await memberKey(req))) return json({ error: "Kein Zugriff" }, 403);
  const raw = new URL(req.url).searchParams.get("url") ?? "";
  const url = safeUrl(raw);
  if (!url) return json({ error: "Ungültiger Link" }, 400);
  try {
    const { buf, finalUrl } = await fetchCapped(url, MAX_HTML, "text/html,application/xhtml+xml");
    const html = new TextDecoder().decode(buf);
    let recipe: any = null;
    for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try { recipe = findRecipe(JSON.parse(m[1].trim())); } catch { /* fehlerhaftes JSON überspringen */ }
      if (recipe) break;
    }
    const source = finalUrl || url.href;
    if (!recipe) {
      // Kein Rezept gefunden: wenigstens Titel und Bild der Seite übernehmen
      const title = meta(html, "og:title") || clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
      const img = meta(html, "og:image");
      return json({ found: false, recipe: { name: title.slice(0, 120), source_url: source, ingredients: [], image_path: img ? await storeImage(img, source) : null } });
    }
    const prep = minutes(recipe.prepTime), cook = minutes(recipe.cookTime), total = minutes(recipe.totalTime);
    const img = imageUrl(recipe.image);
    const instr = steps(recipe.recipeInstructions);
    return json({
      found: true,
      recipe: {
        name: clean(recipe.name).slice(0, 120),
        servings: servings(recipe.recipeYield),
        prep_min: prep,
        cook_min: cook || (total > prep ? total - prep : 0),
        ingredients: (Array.isArray(recipe.recipeIngredient) ? recipe.recipeIngredient : recipe.ingredients ?? []).map(clean).filter(Boolean),
        instructions: numbered(instr),
        tags: [...new Set([...list(recipe.keywords), ...list(recipe.recipeCategory)])].slice(0, 8),
        source_url: source,
        image_path: img ? await storeImage(img, source) : null,
      },
    });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 502);
  }
});
