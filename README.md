# AldenIOs

Familien-Dashboard für Matti und Malin: Termine, Aufgaben, Essen und Wetter auf einen Blick, auf Deutsch und Schwedisch.

- `app/` – die Web-App (läuft über GitHub Pages, installierbar auf Android und Windows)
- `supabase/` – Datenbankschema und die Funktionen für Google Kalender und den Essensplan aus Base44
- `briefing/` – das Morgenbriefing per WhatsApp (GitHub Actions, Mo–Fr 6:00/6:30, Sa–So 8:00 Uhr)

Einrichtung: siehe [SETUP.md](SETUP.md).

Im Code stehen keine Schlüssel oder privaten Daten. Alles Geheime liegt in den Secrets von Supabase und GitHub.
