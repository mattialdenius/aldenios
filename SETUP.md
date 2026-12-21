# AldenIOs einrichten

Diese Anleitung führt dich einmal durch die Einrichtung. Rechne mit etwa einer Stunde.
Schritte, die Claude für dich übernehmen kann, sind markiert.

Die App läuft danach unter **https://mattialdenius.github.io/aldenios/**.

---

## 1. Google: Kalender anlegen

1. Öffne [Google Kalender](https://calendar.google.com) mit deinem Konto.
2. Links bei „Weitere Kalender“ auf **+** → **Neuen Kalender erstellen**. Lege drei Kalender an:
   - `Familie`
   - `Matti`
   - `Malin`
3. Gib alle drei Kalender für Malin frei: Kalender-Einstellungen → „Für bestimmte Personen freigeben“ → Malins Google-Adresse → **Änderungen an Terminen vornehmen**.
4. Notiere dir bei jedem Kalender die **Kalender-ID** (Einstellungen → „Kalender integrieren“, sieht aus wie `abc123@group.calendar.google.com`).

## 2. Google Cloud: Anmeldung und Kalenderzugriff

1. Öffne die [Google Cloud Console](https://console.cloud.google.com/) und lege ein neues Projekt `AldenIOs` an.
2. **Kalender-Schnittstelle einschalten:** „APIs & Dienste“ → „Bibliothek“ → *Google Calendar API* → **Aktivieren**.
3. **Dienstkonto für den Kalender:** „IAM & Verwaltung“ → „Dienstkonten“ → **Dienstkonto erstellen** (Name `aldenios`, keine Rollen nötig).
   Danach beim Dienstkonto → „Schlüssel“ → **Schlüssel hinzufügen** → **JSON**. Die heruntergeladene Datei gut aufheben und nie in GitHub hochladen.
4. Gib die drei Kalender aus Schritt 1 zusätzlich für die E-Mail-Adresse des Dienstkontos frei (endet auf `iam.gserviceaccount.com`), wieder mit **Änderungen an Terminen vornehmen**.
5. **„Mit Google anmelden“:** „APIs & Dienste“ → „OAuth-Zustimmungsbildschirm“ → Typ *Extern*, App-Name `AldenIOs`, eure beiden Adressen als **Testnutzer** eintragen.
   Dann „Anmeldedaten“ → **Anmeldedaten erstellen** → **OAuth-Client-ID** → Typ *Webanwendung*.
   Bei „Autorisierte Weiterleitungs-URIs“ eintragen: `https://paylyjnrfyorpyojocwg.supabase.co/auth/v1/callback` (die Adresse deines Supabase-Projekts).
   Client-ID und Clientschlüssel notieren.

## 3. Supabase: Datenbank und Anmeldung

1. In Supabase → **SQL Editor** den Inhalt von [`supabase/schema.sql`](supabase/schema.sql) einfügen, danach genauso [`supabase/meals.sql`](supabase/meals.sql) (Rezepte, Essensplan, Einkauf, Wünsche).
   Vorher `MATTI_GOOGLE_EMAIL` und `MALIN_GOOGLE_EMAIL` durch eure echten Google-Adressen ersetzen. Dann **Run**.
   *(Erledigt von Claude am 17.12.2026.)*
2. **Authentication** → **Sign In / Providers** → **Google** einschalten, Client-ID und Clientschlüssel aus Schritt 2.5 eintragen.
3. **Authentication** → **URL Configuration**:
   - Site URL: `https://mattialdenius.github.io/aldenios/`
   - Redirect URLs: `https://mattialdenius.github.io/aldenios/**`
4. **Edge Functions** bereitstellen: `calendar`, `meals`, `recipe-import` und `notify` aus dem Ordner `supabase/functions`.
   *(Erledigt von Claude am 17.12.2026.)* Per Kommandozeile ginge es so:
   `npx supabase functions deploy calendar meals recipe-import notify --no-verify-jwt --project-ref DEIN-PROJEKT`
5. **Edge Functions** → **Secrets** anlegen:

   | Name | Wert |
   |---|---|
   | `GOOGLE_SERVICE_ACCOUNT` | kompletter Inhalt der JSON-Datei aus Schritt 2.3 |
   | `CAL_FAMILIE` | Kalender-ID „Familie“ |
   | `CAL_MATTI` | Kalender-ID „Matti“ |
   | `CAL_MALIN` | Kalender-ID „Malin“ |
   | `B44_TOKEN` | dein Base44-Zugangsschlüssel (am besten einen neuen erstellen) |

6. In [`app/js/config.js`](app/js/config.js) die Projekt-URL und den **anon/publishable key** eintragen (Supabase → Project Settings → API). Diese beiden Werte sind öffentlich und dürfen im Code stehen.
   *(Erledigt von Claude am 17.12.2026.)*

## 4. GitHub: App veröffentlichen

1. Im Repository → **Settings** → **Pages** → Source: **GitHub Actions**.
2. Danach baut sich die App bei jeder Änderung im Ordner `app/` automatisch neu (Reiter **Actions**).

## 5. WhatsApp-Briefing (CallMeBot)

Jede Person schaltet ihre Nummer einmal frei:

1. Die aktuelle Telefonnummer von CallMeBot auf [callmebot.com → WhatsApp](https://www.callmebot.com/blog/free-api-whatsapp-messages/) nachsehen und als Kontakt speichern.
2. Per WhatsApp an diesen Kontakt schicken: `I allow callmebot to send me messages`
3. Die Antwort enthält einen **API-Key**.

Dann im Repository → **Settings** → **Secrets and variables** → **Actions** → **New repository secret** anlegen:

| Name | Wert |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT` | Inhalt der JSON-Datei (wie oben) |
| `CAL_FAMILIE`, `CAL_MATTI`, `CAL_MALIN` | Kalender-IDs |
| `B44_TOKEN` | Base44-Zugangsschlüssel |
| `SUPABASE_URL` | Supabase-Projekt-URL |
| `SUPABASE_SERVICE_KEY` | Supabase **service_role** key (geheim, nur hier eintragen) |
| `MATTI_PHONE` | z. B. `+4917612345678` |
| `MATTI_CALLMEBOT_KEY` | Mattis API-Key |
| `MALIN_PHONE` | Malins Nummer |
| `MALIN_CALLMEBOT_KEY` | Malins API-Key |

**Testen:** Reiter **Actions** → **Morgenbriefing** → **Run workflow**. Dann kommt die Nachricht sofort.
Danach läuft es automatisch: Mo–Fr Matti um 6:00 und Malin um 6:30, Sa–So beide um 8:00 Uhr. Jedes Briefing kommt höchstens einmal am Tag und höchstens 3 Stunden zu spät.

**Wecker über Supabase (wichtig):** GitHub startet geplante Läufe in diesem Repo kaum. Deshalb stößt Supabase den Workflow morgens alle 15 Minuten an (`supabase/briefing_trigger.sql`, schon eingerichtet). Dafür braucht Supabase einen GitHub-Schlüssel:

1. GitHub → Profilbild → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Name `AldenIOs Briefing`, Ablauf möglichst lang (z. B. 1 Jahr; Ablaufdatum notieren), **Only select repositories** → `aldenios`.
3. **Repository permissions** → **Actions** → **Read and write**. Sonst nichts. → **Generate token** und kopieren.
4. Supabase → Projekt → **SQL Editor** → ausführen (Token einsetzen):
   `select vault.create_secret('github_pat_…', 'github_briefing_pat');`
   Neuer Token später: `select vault.update_secret(id, 'github_pat_…') from vault.secrets where name = 'github_briefing_pat';`

**Wenn doch eins ausfällt:** Ist ein Briefing 45 Minuten nach seiner Zeit noch nicht raus, schlägt ein Lauf fehl und GitHub schickt dir eine E-Mail („Run failed: Morgenbriefing“).

## 6. TimeTree nach Google Kalender umziehen

1. Python 3.11 oder neuer installieren.
2. In der Eingabeaufforderung: `pip install timetree-exporter`
3. `timetree-exporter -o timetree.ics` → TimeTree-Zugangsdaten eingeben → Kalender auswählen.
4. In Google Kalender → Einstellungen → **Importieren** → Datei wählen → Ziel **Familie**.
5. Ein paar Termine prüfen, vor allem wiederkehrende. Ab dann nur noch in Google oder AldenIOs eintragen.

*(Claude kann das über deinen verbundenen Computer für dich ausführen. Das Passwort tippst du dabei selbst ein.)*

## 7. Auf den Geräten installieren

Auf Tablet und Handy die Adresse in **Chrome** öffnen → Menü ⋮ → **App installieren** (oder „Zum Startbildschirm hinzufügen“).
Auf Windows in Chrome oder Edge das Installieren-Symbol in der Adressleiste anklicken.

---

### Gut zu wissen

- **Essen:** Rezepte, Essensplan, Einkaufsliste und Wünsche liegen in Supabase, Rezeptbilder im privaten Speicher `recipe-images`.
  Bis zum Umstieg holt der Workflow **Essensdaten aus Base44 abgleichen** stündlich alles aus der alten Base44-App (Reiter **Actions** → **Run workflow** für sofort).

- **Wer sieht was:** Dienstliche Aufgaben sieht nur die eigene Person. Aufgaben mit „privat + dienstlich“ sind für beide sichtbar.
  Ebenso bei Terminen: „dienstlich“ markierte im eigenen Kalender sieht nur die eigene Person. Private Termine und alles im Familienkalender sehen beide.
  Die Markierung gibt es nur in AldenIOs; direkt in Google eingetragene Termine gelten als privat, bis man sie in der App als dienstlich markiert.
- **Geburtstage** kommen aus der Geburtstagsliste in AldenIOs und aus Kalenderterminen, in deren Titel „Geburtstag“ oder „födelsedag“ steht (z. B. aus TimeTree).
  Die automatischen Geburtstage aus Google-Kontakten kann das Dienstkonto nicht lesen.
- **Wetterort** lässt sich in der App über „Ort ändern“ umstellen, zum Beispiel im Urlaub. Das Briefing nutzt denselben Ort.

## Benachrichtigungen bei neuen Familienterminen

- `supabase/notify.sql` legt die Hinweise (`notices`), die Geräte (`push_subs`) und die Prüfung alle 10 Minuten an.
- Im Vault liegen `notify_vapid_public`, `notify_vapid_private` (Web-Push-Schlüssel) und `notify_cron_key`. Der öffentliche Schlüssel steht zusätzlich in `app/js/config.js`.
- Termine, die in AldenIOs im Kalender „Familie“ angelegt werden, melden sich sofort. Termine, die direkt in Google eingetragen werden, findet die Prüfung (Ersteller = Google-Konto aus `members`).
- Auf jedem Gerät einmal einschalten: Avatar oben rechts → „Benachrichtigungen“ → „Einschalten“ (oder die Frage auf der Startseite). Am besten in der installierten App.
