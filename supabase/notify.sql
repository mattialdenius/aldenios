-- AldenIOs – Hinweise bei neuen Familienterminen (Info in der App + Push mit Punkt am App-Symbol)
-- Ergänzt schema.sql. In Supabase bereits angewendet (2026-12-21).
-- Benötigt im Vault: 'notify_vapid_public', 'notify_vapid_private' (Web-Push-Schlüssel) und 'notify_cron_key'.

-- Hinweise: einer pro Person und Termin. Die App zeigt die ungelesenen oben an, mit X wegklickbar.
create table if not exists public.notices (
  id         uuid primary key default gen_random_uuid(),
  for_member text not null references public.members(key) on delete cascade,
  by_member  text references public.members(key),     -- wer den Termin eingetragen hat (null = unbekannt)
  kind       text not null default 'event',
  ev_id      text not null,                            -- Google-Termin-ID
  title      text not null,
  ev_start   text,                                     -- '2026-12-22' (ganztägig) oder '2026-12-22T15:00:00+01:00'
  all_day    boolean not null default false,
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  unique (for_member, ev_id)
);
create index if not exists notices_unread on public.notices (for_member) where read_at is null;

-- Geräte, die Push-Benachrichtigungen bekommen (eine Zeile pro Browser/App-Installation)
create table if not exists public.push_subs (
  endpoint   text primary key,
  member     text not null references public.members(key) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);

alter table public.notices   enable row level security;
alter table public.push_subs enable row level security;

grant select, update on public.notices to authenticated;
grant select, insert, update, delete on public.notices, public.push_subs to service_role;

drop policy if exists notices_own on public.notices;
create policy notices_own on public.notices for select using (for_member = public.my_key());
drop policy if exists notices_read on public.notices;
create policy notices_read on public.notices for update using (for_member = public.my_key()) with check (for_member = public.my_key());

-- Gerät an-/abmelden. Über Funktionen, damit ein gemeinsam genutztes Gerät (Tablet) beim Personenwechsel
-- einfach auf die neu angemeldete Person umgeschrieben wird.
create or replace function public.save_push_sub(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare k text := public.my_key();
begin
  if k is null then raise exception 'Kein Zugriff'; end if;
  insert into public.push_subs (endpoint, member, p256dh, auth) values (p_endpoint, k, p_p256dh, p_auth)
  on conflict (endpoint) do update set member = k, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;

create or replace function public.drop_push_sub(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_subs where endpoint = p_endpoint and member = public.my_key()
$$;

revoke all on function public.save_push_sub(text, text, text) from public, anon;
revoke all on function public.drop_push_sub(text) from public, anon;
grant execute on function public.save_push_sub(text, text, text) to authenticated;
grant execute on function public.drop_push_sub(text) to authenticated;

-- Schlüssel aus dem Vault für die Edge Function "notify" (nur mit Service-Rolle aufrufbar)
create or replace function public.notify_config() returns jsonb
language sql stable security definer set search_path = public, vault as $$
  select jsonb_object_agg(name, decrypted_secret) from vault.decrypted_secrets
  where name in ('notify_vapid_public', 'notify_vapid_private', 'notify_cron_key')
$$;
revoke all on function public.notify_config() from public, anon, authenticated;
grant execute on function public.notify_config() to service_role;

-- Live-Anzeige: ein neuer Hinweis erscheint sofort in der geöffneten App
do $$ begin
  begin alter publication supabase_realtime add table public.notices; exception when others then null; end;
end $$;

-- Regelmäßige Prüfung: Termine, die direkt in Google (Handy-Kalender) eingetragen wurden.
-- Termine aus AldenIOs melden sich sofort selbst.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.trigger_notify_check() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'notify_cron_key' limit 1;
  if k is null then raise notice 'notify_cron_key fehlt im Vault'; return; end if;
  perform net.http_post(
    url := 'https://paylyjnrfyorpyojocwg.supabase.co/functions/v1/notify',
    body := '{"action":"check"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', k)
  );
end $$;
revoke all on function public.trigger_notify_check() from public, anon, authenticated;

select cron.schedule('notify-check', '*/10 * * * *', $$select public.trigger_notify_check()$$);
