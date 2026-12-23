-- Brisbane Badminton — website photos changed by admins (migration 0018)
--
-- Admin → Site images lists every background and page photo on the website. Uploading a new one
-- stores its URL here under the slot's key (e.g. 'about.hero'); no row = the original photo.
-- Photos are stored in the public bucket 'site-images'. Run after 0017. Safe to run more than once.

create table if not exists public.site_images (
  key         text primary key check (key ~ '^[a-z0-9.-]{1,60}$'),
  url         text not null check (url ~ '^(/|https://)'),
  updated_at  timestamptz not null default now()
);

alter table public.site_images enable row level security;

drop policy if exists "site images: public read" on public.site_images;
create policy "site images: public read" on public.site_images
  for select to anon, authenticated
  using (true);

drop policy if exists "site images: admin write" on public.site_images;
create policy "site images: admin write" on public.site_images
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-images', 'site-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "site images bucket: public read" on storage.objects;
create policy "site images bucket: public read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'site-images');

drop policy if exists "site images bucket: admin upload" on storage.objects;
create policy "site images bucket: admin upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-images' and public.is_admin());

drop policy if exists "site images bucket: admin delete" on storage.objects;
create policy "site images bucket: admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'site-images' and public.is_admin());
