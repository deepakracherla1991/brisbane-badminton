-- Brisbane Badminton — make-up credits for joining after the term started (migration 0014)
--
-- A player who books after the term has started gets a class credit for each session of their
-- classes they missed before joining, up to the plan's make-up limit (2 per term; none for plans
-- without make-ups, like the Starter Plan). Credits are used to book make-ups in any suitable
-- class with a free place this term, exactly like credits from cancelling a class, and they
-- count towards the same per-term limit.
-- Run after 0013. Safe to run more than once.

alter table public.class_credits add column if not exists kind text not null default 'cancelled';
alter table public.class_credits drop constraint if exists class_credits_kind_check;
alter table public.class_credits add constraint class_credits_kind_check check (kind in ('cancelled', 'late_join'));

-- Gives a booking its late-join credits. Idempotent: calling it again adds nothing new.
-- Returns how many credits were added.
create or replace function public.grant_late_join_credits(p_booking_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
  v_term public.terms;
  v_limit int;
  v_used int;
  v_added int := 0;
  r record;
begin
  select * into v_b from public.bookings where id = p_booking_id and (parent_id = auth.uid() or public.is_admin()) for update;
  if not found or v_b.status not in ('reserved', 'confirmed') then return 0; end if;
  -- Only once per booking: skip if it already has late-join credits.
  if exists (select 1 from public.class_credits where booking_id = v_b.id and kind = 'late_join') then return 0; end if;

  select * into v_term from public.terms where id = v_b.term_id;
  select coalesce(makeup_limit, 2) into v_limit from public.plans where id = v_b.plan_id;
  v_limit := coalesce(v_limit, 2);
  select count(*) into v_used from public.class_credits where booking_id = v_b.id;
  if v_limit - v_used <= 0 then return 0; end if;

  -- Sessions of the booked classes that started before the booking was made (most recent first).
  for r in
    select c.id as class_id, d::date as session_date
      from public.enrolments e
      join public.classes c on c.id = e.class_id
      cross join generate_series(v_term.starts_on, least(v_term.ends_on, (v_b.created_at at time zone 'Australia/Brisbane')::date), interval '1 day') d
     where e.booking_id = v_b.id
       and e.status = 'enrolled'
       and extract(dow from d) = c.day_of_week
       and public.session_starts_at(c, d::date) < v_b.created_at
     order by d desc, c.start_time desc
     limit v_limit - v_used
  loop
    insert into public.class_credits (booking_id, student_id, term_id, class_id, missed_on, kind)
    values (v_b.id, v_b.student_id, v_b.term_id, r.class_id, r.session_date, 'late_join')
    on conflict (booking_id, class_id, missed_on) do nothing;
    if found then v_added := v_added + 1; end if;
  end loop;
  return v_added;
end;
$$;

revoke all on function public.grant_late_join_credits(uuid) from public, anon;
grant execute on function public.grant_late_join_credits(uuid) to authenticated;

-- Audit log: label late-join credits separately from cancellations.
create or replace function public.log_class_credit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.class_credits := coalesce(new, old);
  v_action text;
  v_class uuid;
  v_date date;
begin
  if tg_op = 'INSERT' then
    v_action := case when new.kind = 'late_join' then 'credit.late_join' else 'credit.class_cancelled' end;
    v_class := new.class_id; v_date := new.missed_on;
  elsif tg_op = 'DELETE' then
    v_action := 'credit.removed'; v_class := old.class_id; v_date := old.missed_on;
  elsif new.makeup_class_id is not null and old.makeup_class_id is distinct from new.makeup_class_id or new.makeup_on is distinct from old.makeup_on and new.makeup_on is not null then
    v_action := 'credit.makeup_booked'; v_class := new.makeup_class_id; v_date := new.makeup_on;
  elsif new.makeup_class_id is null and old.makeup_class_id is not null then
    v_action := 'credit.makeup_cancelled'; v_class := old.makeup_class_id; v_date := old.makeup_on;
  else
    return null;
  end if;

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (
    auth.uid(), v_action, 'booking', v_row.booking_id::text,
    jsonb_build_object(
      'credit_id', v_row.id,
      'student', (select full_name from public.students where id = v_row.student_id),
      'class', (select name from public.classes where id = v_class),
      'start_time', (select start_time from public.classes where id = v_class),
      'date', v_date
    )
  );
  return null;
end;
$$;
