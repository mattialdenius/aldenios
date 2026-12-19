# AldenIOs

Familien-Dashboard für Matti und Malin: Termine, Aufgaben, Essen und Wetter auf einen Blick, auf Deutsch und Schwedisch.

- `app/` – die Web-App (läuft über GitHub Pages, installierbar auf Android und Windows)
- `supabase/` – Datenbankschema (Aufgaben, Essen) und die Funktion für Google Kalender
- `scripts/base44-sync.mjs` – übernimmt bis zum Umstieg die Daten aus der alten Base44-Essens-App
- `briefing/` – das Morgenbriefing per WhatsApp (GitHub Actions, Mo–Fr 6:00/6:30, Sa–So 8:00 Uhr)

Einrichtung: siehe [SETUP.md](SETUP.md).

Im Code stehen keine Schlüssel oder privaten Daten. Alles Geheime liegt in den Secrets von Supabase und GitHub.
