-- Brisbane Badminton — Pro Shop products managed by admins (migration 0025)
--
-- Admin → Pro shop manages categories, up to three levels (e.g. Racquets → Yonex → Astrox), and products
-- (photos, brand, description, price, sale price, in stock). /pro-shop lists them by category and
-- each product has its own page. Photos upload to the public 'program-images' bucket (migration 0013).
-- Adds a starter set of categories the first time. Run after 0024. Safe to run more than once.

create table if not exists public.shop_categories (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.shop_categories (id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 60),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{1,70}$'),
  description text check (description is null or length(description) <= 300),
  sort_order  integer not null default 100,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  check (parent_id is distinct from id)
);

create table if not exists public.shop_products (
  id               uuid primary key default gen_random_uuid(),
  category_id      uuid references public.shop_categories (id) on delete set null,
  name             text not null check (length(btrim(name)) between 1 and 120),
  slug             text not null unique check (slug ~ '^[a-z0-9-]{1,130}$'),
  brand            text check (brand is null or length(brand) <= 60),
  description      text check (description is null or length(description) <= 4000),
  price_cents      integer not null check (price_cents >= 0),
  sale_price_cents integer check (sale_price_cents is null or sale_price_cents >= 0),
  images           text[] not null default '{}'
                   check (cardinality(images) <= 4 and array_to_string(images, ' ') !~ '(^| )(?!/|https://)'),
  in_stock         boolean not null default true,
  featured         boolean not null default false,
  active           boolean not null default true,
  sort_order       integer not null default 100,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (sale_price_cents is null or sale_price_cents < price_cents)
);

-- Category picture, shown on the shop's category tiles.
alter table public.shop_categories add column if not exists image_url text
  check (image_url is null or image_url ~ '^(/|https://)');

create index if not exists shop_products_category_idx on public.shop_products (category_id);

alter table public.shop_categories enable row level security;
alter table public.shop_products enable row level security;

drop policy if exists "shop categories: public read active" on public.shop_categories;
create policy "shop categories: public read active" on public.shop_categories
  for select to anon, authenticated using (active or public.is_admin());
drop policy if exists "shop categories: admin write" on public.shop_categories;
create policy "shop categories: admin write" on public.shop_categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "shop products: public read active" on public.shop_products;
create policy "shop products: public read active" on public.shop_products
  for select to anon, authenticated using (active or public.is_admin());
drop policy if exists "shop products: admin write" on public.shop_products;
create policy "shop products: admin write" on public.shop_products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Starter categories (only when there are none yet). Edit or delete them in Admin → Pro shop.
do $$
declare
  v_racquets uuid;
  v_shuttles uuid;
  v_yonex uuid;
begin
  if exists (select 1 from public.shop_categories) then return; end if;
  insert into public.shop_categories (name, slug, sort_order) values ('Racquets', 'racquets', 10) returning id into v_racquets;
  insert into public.shop_categories (name, slug, sort_order) values ('Shuttlecocks', 'shuttlecocks', 20) returning id into v_shuttles;
  insert into public.shop_categories (name, slug, sort_order) values
    ('Shoes', 'shoes', 30), ('Bags', 'bags', 40), ('Strings', 'strings', 50),
    ('Grips & overgrips', 'grips', 60), ('Apparel', 'apparel', 70), ('Accessories', 'accessories', 80);
  insert into public.shop_categories (parent_id, name, slug, sort_order) values (v_racquets, 'Yonex', 'racquets-yonex', 10) returning id into v_yonex;
  insert into public.shop_categories (parent_id, name, slug, sort_order) values
    (v_yonex, 'Astrox', 'racquets-yonex-astrox', 10), (v_yonex, 'Nanoflare', 'racquets-yonex-nanoflare', 20), (v_yonex, 'Arcsaber', 'racquets-yonex-arcsaber', 30),
    (v_racquets, 'Victor', 'racquets-victor', 20), (v_racquets, 'Li-Ning', 'racquets-li-ning', 30),
    (v_shuttles, 'Feather', 'shuttlecocks-feather', 10), (v_shuttles, 'Nylon', 'shuttlecocks-nylon', 20);
end $$;
