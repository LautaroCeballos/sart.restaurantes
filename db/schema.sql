-- ============================================================================
-- Mesa Viva — esquema multi-tenant (Postgres / Supabase)
--
-- Una sola base para todos los restaurantes. El aislamiento se hace con
-- restaurant_id + Row Level Security, no con una base por cliente.
--
-- Ejecutar en el SQL Editor de un proyecto Supabase nuevo (región sa-east-1).
-- ============================================================================

create extension if not exists pgcrypto;

-- Enums ---------------------------------------------------------------------

create type dish_shape as enum ('steak', 'bowl', 'sushi', 'dessert', 'drink', 'plate');
create type media_kind as enum ('photo', 'turntable', 'model_glb', 'model_usdz', 'video');
create type member_role as enum ('owner', 'manager', 'staff');

-- Tenants -------------------------------------------------------------------

create table restaurants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  tagline text,
  description text,
  address text,
  city text,
  phone text,
  whatsapp text,
  instagram text,
  hours text,
  timezone text not null default 'America/Sao_Paulo',
  locale text not null default 'pt-BR',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- user_id referencia auth.users(id) en Supabase.
create table restaurant_members (
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  user_id uuid not null,
  role member_role not null default 'staff',
  created_at timestamptz not null default now(),
  primary key (restaurant_id, user_id)
);

create table tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  number int not null check (number > 0),
  label text,
  seats int not null default 2 check (seats > 0),
  -- token opaco para el QR; no exponer al cliente anónimo
  qr_token text not null default encode(gen_random_bytes(12), 'hex'),
  created_at timestamptz not null default now(),
  unique (restaurant_id, number)
);

-- Contenido -----------------------------------------------------------------

create table categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- Biblioteca global de platos: modelás una picanha y la reutilizás en N locales.
create table dish_templates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  shape dish_shape not null default 'plate',
  color text not null default '#6ee7d7',
  glb_path text,
  usdz_path text,
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);

create table dishes (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  template_id uuid references dish_templates(id) on delete set null,
  slug text not null,
  name text not null,
  description text,
  price_cents int not null check (price_cents >= 0),
  emoji text,
  shape dish_shape not null default 'plate',
  color text not null default '#6ee7d7',
  tags text[] not null default '{}',
  allergens text[] not null default '{}',
  pairing_slug text,
  is_available boolean not null default true,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, slug)
);

create table dish_media (
  id uuid primary key default gen_random_uuid(),
  dish_id uuid not null references dishes(id) on delete cascade,
  kind media_kind not null,
  path text not null,
  bytes int,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table dish_translations (
  dish_id uuid not null references dishes(id) on delete cascade,
  locale text not null,
  name text not null,
  description text,
  primary key (dish_id, locale)
);

-- Analytics / sesiones ------------------------------------------------------

create table scan_sessions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  table_id uuid references tables(id) on delete set null,
  qr_token text,
  user_agent text,
  started_at timestamptz not null default now()
);

create table events (
  id bigint generated always as identity primary key,
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  table_id uuid references tables(id) on delete set null,
  session_id uuid references scan_sessions(id) on delete set null,
  dish_id uuid references dishes(id) on delete set null,
  type text not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index categories_restaurant_idx on categories (restaurant_id, position);
create index dishes_restaurant_category_idx on dishes (restaurant_id, category_id);
create index dishes_template_idx on dishes (template_id);
create index events_restaurant_created_idx on events (restaurant_id, created_at desc);
create index events_restaurant_dish_type_idx on events (restaurant_id, dish_id, type);
create index scan_sessions_restaurant_started_idx on scan_sessions (restaurant_id, started_at desc);

-- RLS -----------------------------------------------------------------------

-- security definer evita recursión de políticas sobre restaurant_members.
create or replace function public.is_member(target_restaurant uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.restaurant_members m
    where m.restaurant_id = target_restaurant
      and m.user_id = auth.uid()
  );
$$;

alter table restaurants enable row level security;
alter table restaurant_members enable row level security;
alter table tables enable row level security;
alter table categories enable row level security;
alter table dish_templates enable row level security;
alter table dishes enable row level security;
alter table dish_media enable row level security;
alter table dish_translations enable row level security;
alter table scan_sessions enable row level security;
alter table events enable row level security;

-- Restaurantes: lectura pública de los activos, escritura sólo de miembros.
create policy restaurants_public_read on restaurants
  for select using (is_active or public.is_member(id));

create policy restaurants_member_write on restaurants
  for all using (public.is_member(id)) with check (public.is_member(id));

create policy members_self_read on restaurant_members
  for select using (user_id = auth.uid() or public.is_member(restaurant_id));

create policy members_owner_write on restaurant_members
  for all using (public.is_member(restaurant_id)) with check (public.is_member(restaurant_id));

-- Mesas: sólo miembros. El menú público resuelve la mesa server-side
-- (service_role o RPC) para no filtrar qr_token.
create policy tables_member_all on tables
  for all using (public.is_member(restaurant_id)) with check (public.is_member(restaurant_id));

-- Categorías y platos: lectura pública si el restaurante está activo.
create policy categories_public_read on categories
  for select using (
    exists (
      select 1 from restaurants r
      where r.id = restaurant_id and (r.is_active or public.is_member(r.id))
    )
  );

create policy categories_member_write on categories
  for all using (public.is_member(restaurant_id)) with check (public.is_member(restaurant_id));

create policy dishes_public_read on dishes
  for select using (
    exists (
      select 1 from restaurants r
      where r.id = restaurant_id and (r.is_active or public.is_member(r.id))
    )
  );

create policy dishes_member_write on dishes
  for all using (public.is_member(restaurant_id)) with check (public.is_member(restaurant_id));

-- Biblioteca global: lectura para miembros; escritura sólo via service_role.
create policy templates_member_read on dish_templates
  for select using (is_public or exists (
    select 1 from dishes d where d.template_id = id and public.is_member(d.restaurant_id)
  ));

-- Media y traducciones heredan el permiso del plato.
create policy dish_media_public_read on dish_media
  for select using (
    exists (select 1 from dishes d where d.id = dish_id)
  );

create policy dish_media_member_write on dish_media
  for all using (
    exists (select 1 from dishes d where d.id = dish_id and public.is_member(d.restaurant_id))
  ) with check (
    exists (select 1 from dishes d where d.id = dish_id and public.is_member(d.restaurant_id))
  );

create policy dish_translations_public_read on dish_translations
  for select using (exists (select 1 from dishes d where d.id = dish_id));

create policy dish_translations_member_write on dish_translations
  for all using (
    exists (select 1 from dishes d where d.id = dish_id and public.is_member(d.restaurant_id))
  ) with check (
    exists (select 1 from dishes d where d.id = dish_id and public.is_member(d.restaurant_id))
  );

-- Analytics: el cliente anónimo puede insertar eventos de un local activo,
-- pero no leerlos. Los dueños leen sólo los suyos.
create policy events_anon_insert on events
  for insert to anon, authenticated
  with check (
    exists (select 1 from restaurants r where r.id = restaurant_id and r.is_active)
  );

create policy events_member_read on events
  for select using (public.is_member(restaurant_id));

create policy sessions_anon_insert on scan_sessions
  for insert to anon, authenticated
  with check (
    exists (select 1 from restaurants r where r.id = restaurant_id and r.is_active)
  );

create policy sessions_member_read on scan_sessions
  for select using (public.is_member(restaurant_id));

-- ============================================================================
-- Seed de demostración: Casa Maré (mismos datos que src/lib/data/demo.ts)
-- ============================================================================

insert into restaurants (
  id, slug, name, tagline, description, address, city, phone, whatsapp,
  instagram, hours
) values (
  '00000000-0000-4000-8000-000000000001',
  'casa-mare',
  'Casa Maré',
  'Cozinha brasileira contemporânea, de frente para o mar.',
  'Peixes do dia, brasa e dendê. Um menu curto, feito para dividir, com ingredientes de produtores do litoral fluminense.',
  'Rua Dias Ferreira, 412 — Leblon',
  'Rio de Janeiro · RJ',
  '+55 21 99999-0000',
  '5521999990000',
  'casamare.rio',
  'Terça a domingo · 18h às 00h'
);

insert into tables (restaurant_id, number, label, seats) values
  ('00000000-0000-4000-8000-000000000001', 1, 'Mesa 01', 2),
  ('00000000-0000-4000-8000-000000000001', 2, 'Mesa 02', 2),
  ('00000000-0000-4000-8000-000000000001', 3, 'Mesa 03', 4);

insert into categories (id, restaurant_id, name, position) values
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', 'Entradas', 1),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000001', 'Principais', 2),
  ('00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000001', 'Drinks', 3);

insert into dishes (
  restaurant_id, category_id, slug, name, description, price_cents, emoji,
  shape, color, tags, allergens, is_featured
) values
  (
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000102',
    'picanha-na-brasa',
    'Picanha na brasa',
    '300 g de picanha maturada, sal de parrilla e farofa de banana.',
    12900, '🥩', 'steak', '#ff6b4a', '{sem-gluten}', '{}', true
  ),
  (
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000103',
    'caipirinha-de-limao',
    'Caipirinha de limão',
    'Cachaça artesanal de Paraty, limão-taiti e açúcar demerara.',
    3400, '🍋', 'drink', '#a3e635', '{vegano,sem-gluten}', '{}', true
  );

-- ---------------------------------------------------------------------------
-- RPC pública: menú completo sin exponer qr_token.
-- Llamada: POST /rest/v1/rpc/get_public_menu { "p_slug": "casa-mare" }
-- ---------------------------------------------------------------------------

create or replace function public.get_public_menu(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'restaurant', jsonb_build_object(
      'id', r.id,
      'slug', r.slug,
      'name', r.name,
      'tagline', r.tagline,
      'description', r.description,
      'address', r.address,
      'city', r.city,
      'phone', r.phone,
      'whatsapp', r.whatsapp,
      'instagram', r.instagram,
      'hours', r.hours
    ),
    'categories', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'restaurantId', c.restaurant_id,
          'name', c.name,
          'order', c.position
        ) order by c.position, c.name
      )
      from categories c
      where c.restaurant_id = r.id
    ), '[]'::jsonb),
    'dishes', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', d.id,
          'restaurantId', d.restaurant_id,
          'categoryId', d.category_id,
          'slug', d.slug,
          'name', d.name,
          'description', d.description,
          'priceCents', d.price_cents,
          'emoji', d.emoji,
          'tags', to_jsonb(d.tags),
          'allergens', to_jsonb(d.allergens),
          'hologram', jsonb_build_object('shape', d.shape, 'color', d.color),
          'available', d.is_available,
          'featured', d.is_featured,
          'pairing', d.pairing_slug
        ) order by c2.position, d.name
      )
      from dishes d
      join categories c2 on c2.id = d.category_id
      where d.restaurant_id = r.id
    ), '[]'::jsonb),
    'tables', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'number', t.number,
          'label', coalesce(t.label, 'Mesa ' || lpad(t.number::text, 2, '0')),
          'seats', t.seats
        ) order by t.number
      )
      from tables t
      where t.restaurant_id = r.id
    ), '[]'::jsonb)
  )
  from restaurants r
  where r.slug = p_slug and r.is_active
  limit 1;
$$;

revoke all on function public.get_public_menu(text) from public;
grant execute on function public.get_public_menu(text) to anon, authenticated;
