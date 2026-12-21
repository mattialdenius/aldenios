// AldenIOs – Termine aus Google Kalender lesen und eintragen
import { calendars, cors, googleToken, json, memberKey } from "../_shared/common.ts";
import { noticeEvent } from "../_shared/notify.ts";

const TZ = "Europe/Berlin";
const WORK_TAG = "aldenios_work";

type Ev = { id: string; cal: string; title: string; start: string; end: string; allDay: boolean; work: boolean; recurring: boolean };

// Dienstliche Termine im persönlichen Kalender sieht nur die eigene Person; Familientermine sehen alle
async function listEvents(me: string, from: string, to: string): Promise<Ev[]> {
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
      const work = e.extendedProperties?.private?.[WORK_TAG] === "1";
      if (work && cal !== "familie" && cal !== me) continue;
      const allDay = !!e.start?.date;
      all.push({
        id: e.id, cal,
        title: e.summary ?? "",
        start: e.start?.dateTime ?? e.start?.date,
        end: e.end?.dateTime ?? e.end?.date,
        allDay,
        work,
        recurring: !!e.recurringEventId,
      });
    }
  }));
  return all.sort((a, b) => a.start.localeCompare(b.start));
}

// Start/Ende im Google-Format aus Datum, Uhrzeit und Dauer
function timing(body: any) {
  if (body.allDay || !body.time) {
    const d = new Date(body.date + "T12:00:00Z");
    // mehrtägige ganztägige Termine behalten ihre Länge
    d.setUTCDate(d.getUTCDate() + Math.max(1, Math.min(366, Math.round(Number(body.days) || 1))));
    return { start: { date: body.date, dateTime: null }, end: { date: d.toISOString().slice(0, 10), dateTime: null } };
  }
  const mins = Math.max(5, Math.min(24 * 60, Number(body.durationMin) || 60));
  const [h, m] = String(body.time).split(":").map(Number);
  const endTotal = h * 60 + m + mins;
  const endDate = new Date(body.date + "T12:00:00Z");
  endDate.setUTCDate(endDate.getUTCDate() + Math.floor(endTotal / 1440));
  const eh = String(Math.floor((endTotal % 1440) / 60)).padStart(2, "0");
  const em = String(endTotal % 60).padStart(2, "0");
  return {
    start: { dateTime: `${body.date}T${body.time}:00`, timeZone: TZ, date: null },
    end: { dateTime: `${endDate.toISOString().slice(0, 10)}T${eh}:${em}:00`, timeZone: TZ, date: null },
  };
}

function eventBody(body: any) {
  if (!body.title || !/^\d{4}-\d{2}-\d{2}$/.test(String(body.date))) throw new Error("Titel und Datum fehlen");
  if (body.time && !/^\d{2}:\d{2}$/.test(String(body.time))) throw new Error("Uhrzeit ungültig");
  return {
    summary: String(body.title).slice(0, 200),
    extendedProperties: { private: { [WORK_TAG]: body.work ? "1" : "0" } },
    ...timing(body),
  };
}

// Kalender, in den jemand schreiben darf: Familie und der eigene
function targetCal(me: string, cal: string) {
  const cals = calendars();
  const key = cal === "familie" ? "familie" : me;
  if (!cals[key]) throw new Error("Kalender nicht eingerichtet: " + key);
  return key;
}

// Bearbeiten/Löschen: Familie, eigener Kalender, beim anderen nur private Termine
async function editableCal(me: string, cal: string, id: string, token: string) {
  const cals = calendars();
  if (!cals[cal]) throw new Error("Kalender nicht eingerichtet: " + cal);
  const r = await gcal("GET", cals[cal], id, token);
  if (!r.ok) throw new Error("Termin nicht gefunden");
  const ev = await r.json();
  if (cal !== "familie" && cal !== me && ev.extendedProperties?.private?.[WORK_TAG] === "1") throw new Error("Kein Zugriff");
  return ev;
}

function gcal(method: string, calId: string, id: string, token: string, body?: unknown, suffix = "") {
  return fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events${id ? "/" + encodeURIComponent(id) : ""}${suffix}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function check(r: Response) {
  if (!r.ok) throw new Error("Google Kalender: " + r.status + " " + (await r.text()).slice(0, 200));
  return r.status === 204 ? {} : await r.json();
}

async function createEvent(me: string, body: any) {
  const cal = targetCal(me, body.cal);
  const ev: any = eventBody(body);
  if (!body.work) delete ev.extendedProperties.private[WORK_TAG];
  // Familientermine merken, wer sie eingetragen hat (die regelmäßige Prüfung meldet sie dann nicht noch einmal)
  if (cal === "familie") ev.extendedProperties.private.aldenios_by = me;
  if (!Object.keys(ev.extendedProperties.private).length) delete ev.extendedProperties;
  for (const k of ["start", "end"]) for (const f of ["date", "dateTime"]) if (ev[k][f] === null) delete ev[k][f];
  const created = await check(await gcal("POST", calendars()[cal], "", await googleToken(), ev));
  // Die anderen sofort benachrichtigen (Info in der App + Push); ein Fehler dabei verhindert den Termin nicht
  if (cal === "familie") await noticeEvent(me, created).catch((e) => console.error("notice", e));
  return created;
}

async function updateEvent(me: string, body: any) {
  const id = String(body.id || ""), from = String(body.fromCal || "");
  if (!id) throw new Error("Termin-ID fehlt");
  const token = await googleToken(), cals = calendars();
  await editableCal(me, from, id, token);
  // Wiederholungstermine: nur dieser eine Termin wird geändert; in einen anderen Kalender verschieben geht dort nicht
  const to = body.cal === from ? from : targetCal(me, body.cal);
  if (to !== from) await check(await gcal("POST", cals[from], id, token, undefined, `/move?destination=${encodeURIComponent(cals[to])}`));
  return check(await gcal("PATCH", cals[to], id, token, eventBody(body)));
}

async function deleteEvent(me: string, cal: string, id: string) {
  const token = await googleToken();
  await editableCal(me, cal, id, token);
  return check(await gcal("DELETE", calendars()[cal], id, token));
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
      return json({ events: await listEvents(me, from, to) });
    }
    if (req.method === "POST") {
      const ev = await createEvent(me, await req.json());
      return json({ ok: true, id: ev.id });
    }
    if (req.method === "PATCH") {
      const ev = await updateEvent(me, await req.json());
      return json({ ok: true, id: ev.id });
    }
    if (req.method === "DELETE") {
      const u = new URL(req.url);
      await deleteEvent(me, u.searchParams.get("cal") ?? "", u.searchParams.get("id") ?? "");
      return json({ ok: true });
    }
    return json({ error: "Methode nicht erlaubt" }, 405);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
