// Hinweise bei neuen Familienterminen: Zeile in "notices" (Info in der App) + Web-Push (Punkt am App-Symbol)
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const TZ = "Europe/Berlin";
const APP_URL = "https://mattialdenius.github.io/aldenios/";

let admin: SupabaseClient | null = null;
export function adminClient() {
  admin ??= createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  return admin;
}

let cfg: Record<string, string> | null = null;
export async function notifyConfig() {
  if (cfg) return cfg;
  const { data, error } = await adminClient().rpc("notify_config");
  if (error) throw error;
  cfg = (data ?? {}) as Record<string, string>;
  return cfg;
}

type Member = { key: string; name: string; lang: string; email: string };
export async function members(): Promise<Member[]> {
  const { data, error } = await adminClient().from("members").select("key,name,lang,email");
  if (error) throw error;
  return data as Member[];
}

const TEXT = {
  de: { title: "Neuer Familientermin", by: (n: string) => `${n} hat eingetragen:`, allDay: "ganztägig", test: "Test: Benachrichtigungen funktionieren 🎉" },
  sv: { title: "Ny familjehändelse", by: (n: string) => `${n} har lagt till:`, allDay: "heldag", test: "Test: aviseringar fungerar 🎉" },
};

export function whenText(start: string, allDay: boolean, lang: string) {
  const L = lang === "sv" ? "sv-SE" : "de-DE";
  const d = new Date(allDay ? start + "T12:00:00Z" : start);
  const day = d.toLocaleDateString(L, { weekday: "short", day: "numeric", month: "short", timeZone: allDay ? "UTC" : TZ });
  return allDay ? `${day} · ${TEXT[lang === "sv" ? "sv" : "de"].allDay}` : `${day}, ${d.toLocaleTimeString(L, { hour: "2-digit", minute: "2-digit", timeZone: TZ })}`;
}

// Push an alle Geräte einer Person; abgelaufene Geräte werden entfernt
export async function pushTo(member: string, payload: Record<string, unknown>) {
  const sb = adminClient(), c = await notifyConfig();
  if (!c.notify_vapid_public || !c.notify_vapid_private) { console.error("VAPID-Schlüssel fehlen im Vault"); return 0; }
  const [{ data: subs }, { count }] = await Promise.all([
    sb.from("push_subs").select("*").eq("member", member),
    sb.from("notices").select("id", { count: "exact", head: true }).eq("for_member", member).is("read_at", null),
  ]);
  const body = JSON.stringify({ ...payload, count: Math.max(1, count ?? 1), url: APP_URL });
  let sent = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
        TTL: 3 * 86400, urgency: "normal",
        vapidDetails: { subject: APP_URL, publicKey: c.notify_vapid_public, privateKey: c.notify_vapid_private },
      });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint);
      else console.error("push", member, code, String((e as Error).message ?? e).slice(0, 200));
    }
  }));
  return sent;
}

export async function pushTest(member: string) {
  const m = (await members()).find((x) => x.key === member);
  const T = TEXT[m?.lang === "sv" ? "sv" : "de"];
  return pushTo(member, { title: "AldenIOs", body: T.test, tag: "aldenios-test" });
}

// Neuer Termin im Familienkalender: alle außer der Person, die ihn eingetragen hat, bekommen einen Hinweis.
// Doppelte Hinweise (App + regelmäßige Prüfung) verhindert die Eindeutigkeit (Person, Termin).
export async function noticeEvent(by: string | null, ev: { id: string; summary?: string; start?: { date?: string; dateTime?: string } }) {
  const start = ev.start?.dateTime ?? ev.start?.date;
  if (!ev.id || !start) return;
  const all = await members(), allDay = !ev.start?.dateTime;
  const rows = all.filter((m) => m.key !== by).map((m) => ({
    for_member: m.key, by_member: by, ev_id: ev.id, title: (ev.summary || "–").slice(0, 200), ev_start: start, all_day: allDay,
  }));
  if (!rows.length) return;
  const { data, error } = await adminClient().from("notices").upsert(rows, { onConflict: "for_member,ev_id", ignoreDuplicates: true }).select();
  if (error) throw error;
  const byName = all.find((m) => m.key === by)?.name;
  await Promise.all((data ?? []).map((n) => {
    const lang = all.find((m) => m.key === n.for_member)?.lang === "sv" ? "sv" : "de", T = TEXT[lang];
    return pushTo(n.for_member, {
      title: T.title,
      body: `${byName ? T.by(byName) + " " : ""}${n.title} · ${whenText(start, allDay, lang)}`,
      tag: "ev-" + ev.id,
    });
  }));
}
