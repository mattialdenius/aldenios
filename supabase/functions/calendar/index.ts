// AldenIOs – Termine aus Google Kalender lesen und eintragen
import { calendars, cors, googleToken, json, memberKey } from "../_shared/common.ts";

const TZ = "Europe/Berlin";
const WORK_TAG = "aldenios_work";

type Ev = { id: string; cal: string; title: string; start: string; end: string; allDay: boolean; work: boolean };

async function listEvents(from: string, to: string): Promise<Ev[]> {
  const token = await googleToken();
  const cals = calendars();
  const all: Ev[] = [];
  await Promise.all(Object.entries(cals).map(async ([cal, id]) => {
    const url = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events`);
    url.searchParams.set("timeMin", new Date(from + "T00:00:00Z").toISOString());
    url.searchParams.set("timeMax", new Date(to + "T23:59:59Z").toISOString());
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("orderBy", "startTime");
    url.searchParams.set("maxResults", "250");
    url.searchParams.set("timeZone", TZ);
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) { console.error("calendar list", cal, r.status, (await r.text()).slice(0, 300)); return; }
    const j = await r.json();
    for (const e of j.items ?? []) {
      if (e.status === "cancelled") continue;
      const allDay = !!e.start?.date;
      all.push({
        id: e.id, cal,
        title: e.summary ?? "",
        start: e.start?.dateTime ?? e.start?.date,
        end: e.end?.dateTime ?? e.end?.date,
        allDay,
        work: e.extendedProperties?.private?.[WORK_TAG] === "1",
      });
    }
  }));
  return all.sort((a, b) => a.start.localeCompare(b.start));
}

async function createEvent(me: string, body: any) {
  const cals = calendars();
  const cal = body.cal === "familie" ? "familie" : me;
  if (!cals[cal]) throw new Error("Kalender nicht eingerichtet: " + cal);
  if (!body.title || !body.date) throw new Error("Titel und Datum fehlen");
  const ev: any = { summary: String(body.title).slice(0, 200) };
  if (body.work) ev.extendedProperties = { private: { [WORK_TAG]: "1" } };
  if (body.allDay || !body.time) {
    const d = new Date(body.date + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + 1);
    ev.start = { date: body.date };
    ev.end = { date: d.toISOString().slice(0, 10) };
  } else {
    const mins = Math.max(5, Math.min(24 * 60, Number(body.durationMin) || 60));
    const [h, m] = String(body.time).split(":").map(Number);
    const endTotal = h * 60 + m + mins;
    const endDate = new Date(body.date + "T12:00:00Z");
    endDate.setUTCDate(endDate.getUTCDate() + Math.floor(endTotal / 1440));
    const eh = String(Math.floor((endTotal % 1440) / 60)).padStart(2, "0");
    const em = String(endTotal % 60).padStart(2, "0");
    ev.start = { dateTime: `${body.date}T${body.time}:00`, timeZone: TZ };
    ev.end = { dateTime: `${endDate.toISOString().slice(0, 10)}T${eh}:${em}:00`, timeZone: TZ };
  }
  const token = await googleToken();
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cals[cal])}/events`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(ev),
  });
  if (!r.ok) throw new Error("Google Kalender: " + r.status + " " + (await r.text()).slice(0, 200));
  return await r.json();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const me = await memberKey(req);
  if (!me) return json({ error: "Kein Zugriff" }, 403);
  try {
    if (req.method === "GET") {
      const u = new URL(req.url);
      const from = u.searchParams.get("from")!, to = u.searchParams.get("to")!;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return json({ error: "from/to fehlen" }, 400);
      return json({ events: await listEvents(from, to) });
    }
    if (req.method === "POST") {
      const ev = await createEvent(me, await req.json());
      return json({ ok: true, id: ev.id });
    }
    return json({ error: "Methode nicht erlaubt" }, 405);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
