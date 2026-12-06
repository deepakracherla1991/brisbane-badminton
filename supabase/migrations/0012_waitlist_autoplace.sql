-- 0012: Automatic placement from the waiting list, level and family-order clean-up.
-- Safe to re-run.

-- ---------------------------------------------------------------------------
-- Levels: "Not Sure" is no longer offered. Children who had it choose a level
-- next time they book (the booking page asks); classes stop listing it.
-- ---------------------------------------------------------------------------
update public.students set level = null where level = 'Not Sure';
update public.classes set levels = array_remove(levels, 'Not Sure') where 'Not Sure' = any (levels);

-- Family order can no longer be set by hand: sibling discounts follow the
-- order children were added to the family.
update public.students set sibling_order = null where sibling_order is not null;

-- ---------------------------------------------------------------------------
-- Waiting list: when a place frees up (a booking is cancelled or expires, or
-- the class limit is raised), the longest-waiting booking whose classes all
-- have room is placed automatically. The parent is emailed by the app
-- (placed_at set, placed_notified_at empty) and the change shows on Admin → Today.
-- ---------------------------------------------------------------------------
alter table public.bookings add column if not exists placed_at timestamptz;
alter table public.bookings add column if not exists placed_notified_at timestamptz;

create or replace function public._fill_from_waitlist(p_class_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_class public.classes;
  v_b record;
  v_n int := 0;
begin
  select * into v_class from public.classes where id = p_class_id for update;
  if not found then return 0; end if;
  -- Nothing to place once the term has finished.
  if exists (select 1 from public.terms t where t.id = v_class.term_id
             and t.ends_on < (now() at time zone 'Australia/Brisbane')::date) then
    return 0;
  end if;

  for v_b in
    select b.id, b.reference from public.bookings b
    where b.status = 'waitlisted'
      and exists (select 1 from public.enrolments e where e.booking_id = b.id and e.class_id = p_class_id and e.status = 'waitlisted')
    order by b.created_at, b.id
    for update of b
  loop
    exit when (select count(*) from public.enrolments where class_id = p_class_id and status = 'enrolled') >= v_class.capacity;
    -- Every class on the booking needs a free place.
    continue when exists (
      select 1 from public.enrolments e join public.classes c on c.id = e.class_id
      where e.booking_id = v_b.id and e.status = 'waitlisted'
        and (select count(*) from public.enrolments x where x.class_id = e.class_id and x.status = 'enrolled') >= c.capacity
    );
    update public.enrolments set status = 'enrolled' where booking_id = v_b.id and status = 'waitlisted';
    update public.bookings set status = 'reserved', placed_at = now(), placed_notified_at = null where id = v_b.id;
    insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
    values (null, 'booking.auto_placed', 'booking', v_b.id::text,
            jsonb_build_object('status', 'waitlisted'),
            jsonb_build_object('status', 'reserved', 'class', v_class.name, 'start_time', v_class.start_time,
                               'student', (select s.full_name from public.bookings b join public.students s on s.id = b.student_id where b.id = v_b.id)));
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function public._fill_from_waitlist(uuid) from public, anon, authenticated;

-- A child leaves a class (booking cancelled or expired).
create or replace function public._enrolment_freed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'enrolled' and (tg_op = 'DELETE' or new.status <> 'enrolled') then
    perform public._fill_from_waitlist(old.class_id);
  end if;
  return null;
end;
$$;
drop trigger if exists enrolment_freed on public.enrolments;
create trigger enrolment_freed after update of status or delete on public.enrolments
  for each row execute function public._enrolment_freed();

-- The class limit is raised.
create or replace function public._class_capacity_raised()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.capacity > old.capacity then
    perform public._fill_from_waitlist(new.id);
  end if;
  return null;
end;
$$;
drop trigger if exists class_capacity_raised on public.classes;
create trigger class_capacity_raised after update of capacity on public.classes
  for each row execute function public._class_capacity_raised();

-- Place anyone who can already fit (e.g. limits raised before this migration).
select public._fill_from_waitlist(c.id) from public.classes c
where exists (select 1 from public.enrolments e where e.class_id = c.id and e.status = 'waitlisted');

-- ---------------------------------------------------------------------------
-- Photo / video consent: once a parent answers yes or no, only the academy can
-- change it.
-- ---------------------------------------------------------------------------
create or replace function public.students_guard()
returns trigger
language plpgsql
as $$
begin
  if new.sibling_order is distinct from old.sibling_order and not public.is_admin() then
    raise exception 'Only the academy can change the family order.' using errcode = '42501';
  end if;
  if old.photo_consent is not null and new.photo_consent is distinct from old.photo_consent and not public.is_admin() then
    raise exception 'Photo and video consent can only be changed by the academy.' using errcode = '42501';
  end if;
  return new;
end;
$$;
