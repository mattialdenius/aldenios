-- AldenIOs – Datenbankschema für Supabase
-- Im Supabase-Dashboard unter "SQL Editor" komplett einfügen und ausführen.
-- Vorher unten bei "members" eure echten Google-E-Mail-Adressen eintragen.

create extension if not exists pgcrypto;

-- Haushaltsmitglieder: nur diese E-Mail-Adressen dürfen AldenIOs nutzen.
create table if not exists public.members (
  key   text primary key,               -- 'matti' | 'malin'
  email text unique not null,
  name  text not null,
  lang  text not null default 'de',     -- 'de' | 'sv'
  color text not null default '#3B7DDD'
);

insert into public.members (key, email, name, lang, color) values
  ('matti', 'MATTI_GOOGLE_EMAIL', 'Matti', 'de', '#3B7DDD'),
  ('malin', 'MALIN_GOOGLE_EMAIL', 'Malin', 'sv', '#E07B2E')
on conflict (key) do update set email = excluded.email, name = excluded.name, lang = excluded.lang, color = excluded.color;

create or replace function public.my_key() returns text
language sql stable security definer set search_path = public as $$
  select key from public.members where lower(email) = lower(auth.jwt() ->> 'email')
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where lower(email) = lower(auth.jwt() ->> 'email'))
$$;

-- Nur angemeldete Nutzer dürfen diese Hilfsfunktionen aufrufen.
revoke execute on function public.my_key() from anon, public;
revoke execute on function public.is_member() from anon, public;
grant execute on function public.my_key() to authenticated;
grant execute on function public.is_member() to authenticated;

-- Aufgaben
create table if not exists public.tasks (
  id         uuid primary key default gen_random_uuid(),
  owner      text references public.members(key),   -- null = Familie
  scope      text not null check (scope in ('privat', 'dienstlich', 'familie')),
  also_other boolean not null default false,        -- erscheint auf privater UND dienstlicher Liste
  title      text not null,
  urgency    smallint not null default 2 check (urgency between 1 and 3),
  duration   smallint not null default 1 check (duration between 1 and 3),
  due        date,
  repeat     jsonb,                                  -- {"kind":"weekly","every":2,"weekday":5} usw.
  done       boolean not null default false,
  done_at    timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope = 'familie') = (owner is null))
);

create table if not exists public.subtasks (
  id       uuid primary key default gen_random_uuid(),
  task_id  uuid not null references public.tasks(id) on delete cascade,
  title    text not null,
  done     boolean not null default false,
  position int not null default 0
);

-- Geburtstage, die im Dashboard eingetragen werden
create table if not exists public.birthdays (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  month      smallint not null check (month between 1 and 12),
  day        smallint not null check (day between 1 and 31),
  year       smallint,
  created_at timestamptz not null default now()
);

-- Gemeinsame Einstellungen (z. B. Wetterort)
create table if not exists public.settings (
  key   text primary key,
  value jsonb not null
);
insert into public.settings (key, value) values
  ('weather_location', '{"name":"Freudenstadt","lat":48.4637,"lon":8.4111}')
on conflict (key) do nothing;

-- Sichtbarkeit: Dienstliche Aufgaben sieht nur die eigene Person (auch dienstliche,
-- die zusätzlich privat markiert sind, bleiben für die andere Person als privat sichtbar).
create or replace function public.can_see_task(t public.tasks) returns boolean
language sql stable set search_path = public as $$
  select public.is_member() and (
    t.scope <> 'dienstlich' or t.owner = public.my_key() or t.also_other
  )
$$;

-- Zugriffsrechte für die Datenschnittstelle (neuere Supabase-Projekte vergeben sie nicht automatisch).
grant usage on schema public to authenticated, service_role;
grant select on public.members to authenticated;
grant select, insert, update, delete on public.tasks, public.subtasks, public.birthdays, public.settings to authenticated;
grant select, insert, update, delete on public.members, public.tasks, public.subtasks, public.birthdays, public.settings to service_role;
grant execute on function public.can_see_task(public.tasks) to authenticated;

alter table public.members   enable row level security;
alter table public.tasks     enable row level security;
alter table public.subtasks  enable row level security;
alter table public.birthdays enable row level security;
alter table public.settings  enable row level security;

drop policy if exists members_read on public.members;
create policy members_read on public.members for select using (public.is_member());

drop policy if exists tasks_all on public.tasks;
create policy tasks_all on public.tasks for all
  using (public.can_see_task(tasks))
  with check (public.is_member() and (scope <> 'dienstlich' or owner = public.my_key()));

drop policy if exists subtasks_all on public.subtasks;
create policy subtasks_all on public.subtasks for all
  using (exists (select 1 from public.tasks t where t.id = task_id and public.can_see_task(t)))
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.can_see_task(t)));

drop policy if exists birthdays_all on public.birthdays;
create policy birthdays_all on public.birthdays for all using (public.is_member()) with check (public.is_member());

drop policy if exists settings_all on public.settings;
create policy settings_all on public.settings for all using (public.is_member()) with check (public.is_member());

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists tasks_touch on public.tasks;
create trigger tasks_touch before update on public.tasks for each row execute function public.touch_updated_at();

-- Live-Abgleich zwischen den Geräten
do $$ begin
  begin alter publication supabase_realtime add table public.tasks; exception when others then null; end;
  begin alter publication supabase_realtime add table public.subtasks; exception when others then null; end;
end $$;
