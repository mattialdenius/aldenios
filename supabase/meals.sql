-- AldenIOs – Essen: Rezepte, Essensplan, Einkaufsliste, Wünsche
-- Ergänzt schema.sql. Im Supabase-Dashboard unter "SQL Editor" einfügen und ausführen.
-- Setzt die Funktion public.is_member() aus schema.sql voraus.

-- Rezepte
create table if not exists public.recipes (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  type         text not null default 'Hauptspeise',   -- Hauptspeise | Beilage | Drink | Fika | …
  image_path   text,                                   -- Pfad im privaten Bildspeicher "recipe-images"
  servings     numeric not null default 4,
  prep_min     int not null default 0,
  cook_min     int not null default 0,
  effort       smallint,                               -- 1–5, leer = unbekannt
  rating       smallint,                               -- 1–5, leer = unbewertet
  tags         text[] not null default '{}',
  ingredients  jsonb not null default '[]',            -- [{"name":"Mehl","amount":"200","unit":"g"}]
  instructions text,
  source_url   text,
  edited_by    text,                                   -- in AldenIOs bearbeitet (dann überschreibt der Base44-Abgleich nichts mehr)
  b44_id       text unique,                            -- Herkunft aus der alten Base44-App
  b44_image    text,                                   -- ursprüngliche Bildadresse (damit Bilder nur einmal kopiert werden)
  created_by   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (effort is null or effort between 1 and 5),
  check (rating is null or rating between 1 and 5)
);

-- Essensplan: ein Eintrag pro Tag, dazu die Gerichte des Tages
create table if not exists public.meal_days (
  date       date primary key,
  notes      text,
  b44_id     text unique,
  edited_by  text,                                     -- in AldenIOs geplant (dann überschreibt der Base44-Abgleich den Tag nicht mehr)
  updated_at timestamptz not null default now()
);

create table if not exists public.meal_dishes (
  id        uuid primary key default gen_random_uuid(),
  date      date not null references public.meal_days(date) on delete cascade,
  recipe_id uuid references public.recipes(id) on delete set null,
  label     text,                                       -- freier Name, wenn es kein Rezept gibt
  position  int not null default 0
);
create index if not exists meal_dishes_date on public.meal_dishes(date);
create index if not exists meal_dishes_recipe on public.meal_dishes(recipe_id);

-- Einkaufsliste (eine gemeinsame Liste)
create table if not exists public.shopping_items (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  amount     text,
  unit       text,
  checked    boolean not null default false,
  source     text not null default 'manual' check (source in ('manual', 'plan', 'wish')),
  category   text,
  b44_id     text unique,
  created_by text,
  created_at timestamptz not null default now()
);

-- Wünsche ("Was wollen wir mal essen / kaufen?")
create table if not exists public.wishes (
  id         uuid primary key default gen_random_uuid(),
  text       text not null,
  done       boolean not null default false,
  b44_id     text unique,
  created_by text,
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.recipes, public.meal_days, public.meal_dishes, public.shopping_items, public.wishes to authenticated, service_role;

alter table public.recipes        enable row level security;
alter table public.meal_days      enable row level security;
alter table public.meal_dishes    enable row level security;
alter table public.shopping_items enable row level security;
alter table public.wishes         enable row level security;

drop policy if exists recipes_all on public.recipes;
create policy recipes_all on public.recipes for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists meal_days_all on public.meal_days;
create policy meal_days_all on public.meal_days for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists meal_dishes_all on public.meal_dishes;
create policy meal_dishes_all on public.meal_dishes for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists shopping_all on public.shopping_items;
create policy shopping_all on public.shopping_items for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists wishes_all on public.wishes;
create policy wishes_all on public.wishes for all to authenticated using (public.is_member()) with check (public.is_member());

drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes for each row execute function public.touch_updated_at();
drop trigger if exists meal_days_touch on public.meal_days;
create trigger meal_days_touch before update on public.meal_days for each row execute function public.touch_updated_at();

-- Privater Bildspeicher: nur Haushaltsmitglieder können Bilder sehen und hochladen
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-images', 'recipe-images', false, 15728640, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false;

drop policy if exists recipe_images_read on storage.objects;
create policy recipe_images_read on storage.objects for select to authenticated
  using (bucket_id = 'recipe-images' and public.is_member());
drop policy if exists recipe_images_write on storage.objects;
create policy recipe_images_write on storage.objects for insert to authenticated
  with check (bucket_id = 'recipe-images' and public.is_member());
drop policy if exists recipe_images_update on storage.objects;
create policy recipe_images_update on storage.objects for update to authenticated
  using (bucket_id = 'recipe-images' and public.is_member());
drop policy if exists recipe_images_delete on storage.objects;
create policy recipe_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-images' and public.is_member());

-- Live-Abgleich zwischen den Geräten (Einkaufsliste beim gemeinsamen Einkaufen)
do $$ begin
  begin alter publication supabase_realtime add table public.shopping_items; exception when others then null; end;
  begin alter publication supabase_realtime add table public.meal_days; exception when others then null; end;
  begin alter publication supabase_realtime add table public.meal_dishes; exception when others then null; end;
  begin alter publication supabase_realtime add table public.wishes; exception when others then null; end;
end $$;

-- Nachträge für bestehende Installationen
alter table public.recipes add column if not exists edited_by text;
alter table public.meal_days add column if not exists edited_by text;
update storage.buckets set file_size_limit = 15728640 where id = 'recipe-images';
