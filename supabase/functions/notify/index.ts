// AldenIOs – Benachrichtigungen
// POST {action:"check"} mit Header x-cron-key (alle 10 Min. von pg_cron): neue Familientermine, die direkt in
//   Google eingetragen wurden, finden und melden. Termine aus AldenIOs meldet die calendar-Function sofort.
// POST {action:"test"} als angemeldetes Mitglied: Test-Push an die eigenen Geräte.
import { calendars, cors, googleToken, json, memberKey } from "../_shared/common.ts";
import { adminClient, members, noticeEvent, notifyConfig, pushTest } from "../_shared/notify.ts";

const STATE_KEY = "notify_checked_at";
const SLACK_MS = 5 * 60_000; // Überlappung, damit an der Grenze nichts verloren geht

async function check() {
  const sb = adminClient(), now = new Date();
  const { data: st } = await sb.from("settings").select("value").eq("key", STATE_KEY).maybeSingle();
  const save = () => sb.from("settings").upsert({ key: STATE_KEY, value: now.toISOString() });
  const last = st?.value ? new Date(st.value as string) : null;
  // Erster Lauf: nur den Zeitpunkt merken, keine alten Termine melden
  if (!last || isNaN(+last)) { await save(); return { first: true }; }
  const since = new Date(Math.max(+last - SLACK_MS, +now - 3 * 86400_000));
  const cal = calendars().familie;
  if (!cal) throw new Error("CAL_FAMILIE fehlt");
  const sa = JSON.parse(Deno.env.get("GOOGLE_SERVICE_ACCOUNT")!).client_email as string;
  const all = await members();
  const url = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal)}/events`);
  url.searchParams.set("updatedMin", since.toISOString());
  url.searchParams.set("showDeleted", "false");
  url.searchParams.set("maxResults", "250");
  const r = await fetch(url, { headers: { Authorization: `Bearer ${await googleToken()}` } });
  if (!r.ok) throw new Error("Google Kalender: " + r.status + " " + (await r.text()).slice(0, 200));
  let found = 0;
  for (const e of (await r.json()).items ?? []) {
    if (e.status === "cancelled" || e.recurringEventId) continue;       // gelöscht oder geänderter Einzeltermin einer Serie
    if (!e.created || new Date(e.created) < since) continue;           // nur neu angelegte, nicht bloß geänderte
    if (e.extendedProperties?.private?.aldenios_by) continue;          // aus AldenIOs: schon gemeldet
    const creator = String(e.creator?.email ?? "").toLowerCase();
    if (creator === sa.toLowerCase()) continue;                         // ältere Einträge aus AldenIOs
    const by = all.find((m) => m.email.toLowerCase() === creator)?.key ?? null;
    await noticeEvent(by, e);
    found++;
  }
  // Alte Hinweise aufräumen
  await sb.from("notices").delete().lt("created_at", new Date(+now - 30 * 86400_000).toISOString());
  await save();
  return { found };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Methode nicht erlaubt" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const cronKey = req.headers.get("x-cron-key");
    if (cronKey) {
      const c = await notifyConfig();
      if (!c.notify_cron_key || cronKey !== c.notify_cron_key) return json({ error: "Kein Zugriff" }, 403);
      return json({ ok: true, ...(await check()) });
    }
    const me = await memberKey(req);
    if (!me) return json({ error: "Kein Zugriff" }, 403);
    if (body.action === "test") return json({ ok: true, sent: await pushTest(me) });
    return json({ error: "Unbekannte Aktion" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
