-- Brisbane Badminton — coach profiles managed by admins (migration 0020)
--
-- Admin → Coaches adds, edits, hides and deletes the coaches shown in "Meet our coaching team" on
-- /academy. Photos upload to the public 'program-images' bucket (migration 0013).
-- Copies in the two current coaches. Run after 0019. Safe to run more than once.

create table if not exists public.academy_coaches (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) between 1 and 80),
  role        text not null default 'Academy coach' check (length(role) <= 80),
  bio         text check (bio is null or length(bio) <= 600),
  image_url   text check (image_url is null or image_url ~ '^(/|https://)'),
  sort_order  integer not null default 100,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.academy_coaches enable row level security;

drop policy if exists "academy coaches: public read active" on public.academy_coaches;
create policy "academy coaches: public read active" on public.academy_coaches
  for select to anon, authenticated
  using (active or public.is_admin());

drop policy if exists "academy coaches: admin write" on public.academy_coaches;
create policy "academy coaches: admin write" on public.academy_coaches
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

insert into public.academy_coaches (name, image_url, sort_order)
select v.name, v.image_url, v.sort_order
from (values
  ('Arthur Lee',    '/images/coaches/arthur-lee.jpg', 10),
  ('Apoorv Mathur', '/images/coaches/apoorv.jpg',     20)
) as v(name, image_url, sort_order)
where not exists (select 1 from public.academy_coaches);
