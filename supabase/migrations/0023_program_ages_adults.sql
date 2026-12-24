-- Brisbane Badminton — program age limits, and adults outside the sibling order (migration 0023)
--
-- 1. Admin → Programs can set a minimum and maximum age per program. Parents only see a program's
--    plans and classes for players of that age (checked on the term start, like class age limits).
-- 2. Players aged 18 or over are adults: they are shown as "Adult", not "2nd child", and they don't
--    count in the sibling order, so they don't get or shift sibling discounts.
-- Run after 0022. Safe to run more than once.

alter table public.academy_programs add column if not exists min_age smallint;
alter table public.academy_programs add column if not exists max_age smallint;

alter table public.academy_programs drop constraint if exists academy_programs_ages_check;
alter table public.academy_programs add constraint academy_programs_ages_check
  check ((min_age is null or min_age between 0 and 120)
     and (max_age is null or max_age between 0 and 120)
     and (min_age is null or max_age is null or min_age <= max_age));

-- Sibling position among the family's children (under 18). Adults are always 1: no sibling discount.
create or replace function public.sibling_position(p_student_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  with fam as (
    select s.id, s.sibling_order, s.created_at,
           s.date_of_birth is not null
             and s.date_of_birth <= ((now() at time zone 'Australia/Brisbane')::date - interval '18 years') as adult
    from public.students s
    where s.owner_id = (select owner_id from public.students where id = p_student_id) and s.active
  )
  select case when (select adult from fam where id = p_student_id) then 1
              else (select pos from (
                      select id, row_number() over (order by coalesce(sibling_order, 1000), created_at, id)::int as pos
                      from fam where not adult
                    ) ranked where id = p_student_id)
         end;
$$;

revoke all on function public.sibling_position(uuid) from public, anon, authenticated;
