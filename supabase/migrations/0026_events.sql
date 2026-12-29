-- Brisbane Badminton — Events & Tournaments posters (migration 0026)
--
-- Admin → Events adds posters (title, event or tournament, dates, location, description and an
-- optional registration link). /events shows the upcoming ones; an event hides itself the day
-- after it ends. Posters upload to the public 'program-images' bucket (migration 0013).
-- Run after 0025. Safe to run more than once.

create table if not exists public.site_events (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'event' check (kind in ('event', 'tournament')),
  title       text not null check (length(btrim(title)) between 1 and 120),
  description text check (description is null or length(description) <= 3000),
  poster_url  text check (poster_url is null or poster_url ~ '^(/|https://)'),
  starts_on   date,
  ends_on     date,
  location    text check (location is null or length(location) <= 120),
  link_url    text check (link_url is null or link_url ~ '^(/|https://)'),
  link_label  text check (link_label is null or length(link_label) <= 40),
  active      boolean not null default true,
  sort_order  integer not null default 100,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

alter table public.site_events enable row level security;

drop policy if exists "site events: public read active" on public.site_events;
create policy "site events: public read active" on public.site_events
  for select to anon, authenticated using (active or public.is_admin());
drop policy if exists "site events: admin write" on public.site_events;
create policy "site events: admin write" on public.site_events
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
