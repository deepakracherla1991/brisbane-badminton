-- Brisbane Badminton — academy programs managed by admins (migration 0013)
--
-- The program cards on /academy come from this table. Admins add, edit, hide,
-- reorder and delete them in the portal (Programs) and upload a photo for each.
-- Photos go in the public "program-images" storage bucket.
-- Safe to run more than once.

create table if not exists public.academy_programs (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null check (char_length(name) between 1 and 80),
  audience    text not null default '' check (char_length(audience) <= 60),
  summary     text not null default '' check (char_length(summary) <= 300),
  href        text not null default '/contact',
  image_url   text,
  sort_order  int  not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists academy_programs_order_idx on public.academy_programs (sort_order, created_at);

alter table public.academy_programs enable row level security;

drop policy if exists "academy programs: public read active" on public.academy_programs;
create policy "academy programs: public read active" on public.academy_programs
  for select to anon, authenticated
  using (active or public.is_admin());

drop policy if exists "academy programs: admin write" on public.academy_programs;
create policy "academy programs: admin write" on public.academy_programs
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Start with the programs that were on the website.
insert into public.academy_programs (slug, name, audience, summary, href, image_url, sort_order) values
  ('little-smashers',   'Little Smashers',            'Young beginners',     'Fun, confidence-building badminton sessions for young children.',       '/contact',             '/images/academy/little-smashers.jpg',       10),
  ('junior-squad',      'Junior Academy Training',    'Junior development',  'Structured 10-week programs with four development levels.',             '/academy/enrol',       '/images/academy/weekly-group-training.jpg', 20),
  ('adult-terms',       'Adult Badminton Coaching',   'Adults',              'Improve your technique, movement and match confidence.',                '/academy/enrol',       '/images/academy/adults-terms.jpg',          30),
  ('personal-training', 'Personal Training',          'All skill levels',    'Individual coaching tailored to your development goals.',               '/contact',             '/images/academy/personal-training-2.jpg',   40),
  ('sparring',          'Sparring & Match Training',  'Competitive players', 'Competitive match practice and tactical development.',                  '/contact',             '/images/academy/sparring.jpg',              50),
  ('holiday-camps',     'School Holiday Training',    'School holidays',     'More court time, more learning and more opportunities to improve.',     '/academy/enrol#camps', '/images/academy/kids-group-training.jpg',   60)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Public storage for program photos (anyone can view; only admins can change)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('program-images', 'program-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "program images: public read" on storage.objects;
create policy "program images: public read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'program-images');

drop policy if exists "program images: admin upload" on storage.objects;
create policy "program images: admin upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'program-images' and public.is_admin());

drop policy if exists "program images: admin update" on storage.objects;
create policy "program images: admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'program-images' and public.is_admin());

drop policy if exists "program images: admin delete" on storage.objects;
create policy "program images: admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'program-images' and public.is_admin());
