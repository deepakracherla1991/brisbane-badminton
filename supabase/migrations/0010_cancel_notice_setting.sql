-- How much notice parents must give to cancel a class (for a credit) or change a make-up,
-- set per term under Admin -> Terms & classes -> Term settings. Default 24 hours.
-- Run after 0008. Safe to run more than once.

alter table public.terms add column if not exists cancel_notice_hours integer not null default 24;
alter table public.terms drop constraint if exists terms_cancel_notice_hours_check;
alter table public.terms add constraint terms_cancel_notice_hours_check check (cancel_notice_hours between 0 and 336);

create or replace function public.cancel_class_session(p_booking_id uuid, p_class_id uuid, p_date date)
returns public.class_credits
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
  v_term public.terms;
  v_class public.classes;
  v_limit int;
  v_used int;
  v_credit public.class_credits;
begin
  select * into v_b from public.bookings where id = p_booking_id and parent_id = auth.uid() for update;
  if not found then raise exception 'Booking not found.' using errcode = 'P0002'; end if;
  if v_b.status not in ('reserved', 'confirmed') then raise exception 'This booking has no classes to cancel.' using errcode = '22023'; end if;
  if not exists (select 1 from public.enrolments where booking_id = v_b.id and class_id = p_class_id and status = 'enrolled') then
    raise exception 'This class is not part of the booking.' using errcode = 'P0002';
  end if;
  select * into v_class from public.classes where id = p_class_id;
  select * into v_term from public.terms where id = v_b.term_id;
  if p_date < v_term.starts_on or p_date > v_term.ends_on or extract(dow from p_date) <> v_class.day_of_week then
    raise exception 'There is no class on that date.' using errcode = '22023';
  end if;
  if public.session_starts_at(v_class, p_date) < now() + make_interval(hours => v_term.cancel_notice_hours) then
    raise exception 'Classes can only be cancelled at least % hours before they start.', v_term.cancel_notice_hours using errcode = '22023';
  end if;
  select coalesce(makeup_limit, 2) into v_limit from public.plans where id = v_b.plan_id;
  v_limit := coalesce(v_limit, 2);
  if v_limit = 0 then raise exception 'The % doesn''t include make-up lessons.', v_b.plan_name using errcode = '22023'; end if;
  select count(*) into v_used from public.class_credits where booking_id = v_b.id;
  if v_used >= v_limit then
    raise exception 'You''ve used all % class cancellations for this term.', v_limit using errcode = '22023';
  end if;
  if exists (select 1 from public.class_credits where booking_id = v_b.id and class_id = p_class_id and missed_on = p_date) then
    raise exception 'This class is already cancelled.' using errcode = '23505';
  end if;
  insert into public.class_credits (booking_id, student_id, term_id, class_id, missed_on)
  values (v_b.id, v_b.student_id, v_b.term_id, p_class_id, p_date)
  returning * into v_credit;
  return v_credit;
end;
$$;

create or replace function public.cancel_makeup(p_credit_id uuid)
returns public.class_credits
language plpgsql
security definer
set search_path = public
as $$
declare
  v_credit public.class_credits;
  v_class public.classes;
  v_hours int;
begin
  select c.* into v_credit from public.class_credits c join public.bookings b on b.id = c.booking_id
   where c.id = p_credit_id and (b.parent_id = auth.uid() or public.is_admin()) for update of c;
  if not found then raise exception 'Credit not found.' using errcode = 'P0002'; end if;
  if v_credit.makeup_class_id is null then raise exception 'No make-up is booked with this credit.' using errcode = '22023'; end if;
  select * into v_class from public.classes where id = v_credit.makeup_class_id;
  select cancel_notice_hours into v_hours from public.terms where id = v_credit.term_id;
  if not public.is_admin() and public.session_starts_at(v_class, v_credit.makeup_on) < now() + make_interval(hours => coalesce(v_hours, 24)) then
    raise exception 'Make-ups can only be changed at least % hours before they start.', coalesce(v_hours, 24) using errcode = '22023';
  end if;
  update public.class_credits set makeup_class_id = null, makeup_on = null, used_at = null
   where id = v_credit.id returning * into v_credit;
  return v_credit;
end;
$$;
