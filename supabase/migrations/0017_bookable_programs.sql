-- Brisbane Badminton — every academy program can have its own plans and classes (migration 0017)
--
-- Programs in Admin → Programs can be made "bookable in the portal". A bookable program gets its own
-- plans (Admin → Plans) and classes (Admin → Terms & classes) inside the shared terms, and parents
-- pick its plans when they book. Term dates, discounts and cancellation notice stay shared.
--
-- booking_key is the value stored in plans.program and classes.program. It never changes once set,
-- so existing bookings keep their program. Junior Academy Training keeps the existing key 'kids';
-- 'advanced' (Advanced Squad, invite only) stays a built-in key.
-- Run after 0016. Safe to run more than once.

alter table public.academy_programs
  add column if not exists booking_key text,
  add column if not exists bookable boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'academy_programs_booking_key_key') then
    alter table public.academy_programs add constraint academy_programs_booking_key_key unique (booking_key);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'academy_programs_booking_key_check') then
    alter table public.academy_programs add constraint academy_programs_booking_key_check
      check (booking_key is null or (booking_key ~ '^[a-z0-9-]{1,60}$' and booking_key <> 'advanced'));
  end if;
end $$;

-- Junior Academy Training is the existing group training program.
update public.academy_programs
   set booking_key = 'kids', bookable = true
 where slug = 'junior-squad' and booking_key is null
   and not exists (select 1 from public.academy_programs where booking_key = 'kids');

-- Plans were limited to 'kids' and 'advanced'; now any program key is allowed.
alter table public.plans drop constraint if exists plans_program_check;
alter table public.plans add constraint plans_program_check check (program ~ '^[a-z0-9-]{1,60}$');
alter table public.classes drop constraint if exists classes_program_check;
alter table public.classes add constraint classes_program_check check (program ~ '^[a-z0-9-]{1,60}$');

-- Parents read bookable programs when booking, even ones not shown on the website.
drop policy if exists "academy programs: public read active" on public.academy_programs;
create policy "academy programs: public read active" on public.academy_programs
  for select to anon, authenticated
  using (active or bookable or public.is_admin());
