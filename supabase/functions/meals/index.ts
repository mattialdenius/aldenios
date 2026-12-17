// AldenIOs – Essensplan aus der Base44-App lesen (nur lesen)
import { cors, json, memberKey } from "../_shared/common.ts";

const BASE = Deno.env.get("B44_API_BASE") ?? "https://mmmm-mumsigmatmedmatti.base44.app/api";

async function b44(path: string) {
  const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${Deno.env.get("B44_TOKEN")}` } });
  if (!r.ok) throw new Error("Base44: " + r.status);
  return r.json();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await memberKey(req))) return json({ error: "Kein Zugriff" }, 403);
  try {
    const u = new URL(req.url);
    const from = u.searchParams.get("from") ?? "", to = u.searchParams.get("to") ?? "9999";
    const plans: any[] = await b44("/entities/MealPlan?sort_by=-date&limit=60");
    const wanted = plans.filter((p) => p.date >= from && p.date <= to);
    const ids = [...new Set(wanted.flatMap((p) => (p.dishes ?? []).map((d: any) => d.recipe_id)).filter(Boolean))];
    const recipes: Record<string, any> = {};
    await Promise.all(ids.map(async (id) => { try { recipes[id] = await b44(`/entities/Recipe/${id}`); } catch { /* übersprungen */ } }));
    const days = wanted.map((p) => {
      const out = { date: p.date, main: [] as string[], sides: [] as string[], other: [] as string[], notes: p.notes ?? "" };
      for (const d of p.dishes ?? []) {
        const r = recipes[d.recipe_id];
        const name = r?.name ?? d.label;
        if (!name) continue;
        if (r?.type === "Beilage") out.sides.push(name);
        else if (!r || r.type === "Hauptspeise") out.main.push(name);
        else out.other.push(name);
      }
      return out;
    }).sort((a, b) => a.date.localeCompare(b.date));
    return json({ days });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
