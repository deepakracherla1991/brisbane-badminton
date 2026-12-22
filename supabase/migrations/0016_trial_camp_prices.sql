-- Brisbane Badminton — trial lesson and holiday camp prices set by admins (migration 0016)
--
-- One settings row holds the trial lesson price and the holiday camp price per week.
-- Admins change them in the portal (Admin → Plans → Trial lessons & holiday camps).
-- Empty (null) means "to be confirmed": the form shows TBC and the team confirms the fee.
-- Run after 0015. Safe to run more than once.

create table if not exists public.academy_settings (
  id                     boolean primary key default true check (id),
  trial_price_cents      integer check (trial_price_cents is null or trial_price_cents >= 0),
  camp_week_price_cents  integer check (camp_week_price_cents is null or camp_week_price_cents >= 0),
  updated_at             timestamptz not null default now()
);

insert into public.academy_settings (id) values (true) on conflict (id) do nothing;

alter table public.academy_settings enable row level security;

drop policy if exists "academy settings: public read" on public.academy_settings;
create policy "academy settings: public read" on public.academy_settings
  for select to anon, authenticated
  using (true);

drop policy if exists "academy settings: admin write" on public.academy_settings;
create policy "academy settings: admin write" on public.academy_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
