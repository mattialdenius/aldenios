// Öffentliche Supabase-Angaben (Projekt-URL und "anon"/"publishable" Key).
// Diese Werte dürfen im Code stehen: Ohne Anmeldung als Haushaltsmitglied gibt die Datenbank nichts heraus.
export const SUPABASE_URL = 'https://paylyjnrfyorpyojocwg.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_QUuyeGKKG-QgAjdLu0zk1A_eZc0Nrd4';
export const DEFAULT_LOCATION = { name: 'Freudenstadt', lat: 48.4637, lon: 8.4111 };
// Übliche Aufenthaltsorte fürs Wetter, solange noch keine eigene Ortsliste gespeichert ist
export const DEFAULT_PLACES = [
  DEFAULT_LOCATION,
  { name: 'Bleichheim', lat: 48.2079, lon: 7.8311 },
  { name: 'Helsingborg', lat: 56.0467, lon: 12.6944 },
  { name: 'Torekov', lat: 56.425, lon: 12.6333 },
  { name: 'Rörum Strand', lat: 55.638, lon: 14.277 },
];
// Öffentlicher Web-Push-Schlüssel (VAPID). Der private Schlüssel liegt nur im Supabase-Vault.
export const VAPID_PUBLIC_KEY = 'BNPwuVLHGv0043oDHkwUEqFge5HDjKwcPWpjxQ0UU7qsqyWI1-10QKuXvzMdYBqh4_0AiQusDMPESmwGbYcnzs8';
