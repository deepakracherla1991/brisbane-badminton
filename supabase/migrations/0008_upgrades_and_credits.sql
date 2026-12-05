-- Upgrades, class credits and make-up sessions.
--
-- * Parents can no longer cancel a booking (no refunds). Only an unfinished card checkout can be
--   cancelled by the parent; the academy can still cancel anything.
-- * Parents can upgrade a booking to a bigger plan in the same term and pay the difference.
-- * Parents can cancel a single class session (24 hours' notice) to get a class credit, up to the
--   plan's make-up limit per term (2 on most plans, none on Starter), and use each credit to book
--   a make-up session in any suitable class with a free place, within the same term.
-- Run after 0006 and 0007.

-- ---------------------------------------------------------------------------
-- Parents may only cancel an unfinished card checkout.
-- ---------------------------------------------------------------------------
create or replace function public.cancel_booking(p_booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings;
begin
  select * into v_booking from public.bookings where id = p_booking_id and (parent_id = auth.uid() or public.is_admin()) for update;
  if not found then raise exception 'Booking not found.' using errcode = 'P0002'; end if;
  if not public.is_admin() and not (v_booking.status = 'pending_payment' and v_booking.payment_status in ('pending', 'failed')) then
    raise exception 'Bookings can''t be cancelled. You can cancel single classes for a make-up credit, or contact the academy.' using errcode = '42501';
  end if;
  update public.bookings set status = 'cancelled' where id = p_booking_id returning * into v_booking;
  update public.enrolments set status = 'withdrawn' where booking_id = p_booking_id and status <> 'withdrawn';
  return v_booking;
end;
$$;

-- ---------------------------------------------------------------------------
-- Upgrade a booking to a bigger plan, keeping its classes and adding more.
-- ---------------------------------------------------------------------------
create function public.upgrade_booking(
  p_booking_id uuid,
  p_plan_id uuid,
  p_add_class_ids uuid[],
  p_payment_method text,
  p_voucher text default null,
  p_files text[] default '{}'
)
returns table (booking_id uuid, due_cents integer)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_b public.bookings;
  v_old public.plans;
  v_plan public.plans;
  v_term public.terms;
  v_student public.students;
  v_class public.classes;
  v_add int := coalesce(array_length(p_add_class_ids, 1), 0);
  v_have int;
  v_used int;
  v_eb int := 0;
  v_sib int := 0;
  v_total int;
  v_due int;
  v_pay text;
begin
  select * into v_b from public.bookings where id = p_booking_id and parent_id = auth.uid() for update;
  if not found then raise exception 'Booking not found.' using errcode = 'P0002'; end if;
  if v_b.status not in ('reserved', 'confirmed') then
    raise exception 'Only reserved or confirmed bookings can be upgraded.' using errcode = '22023';
  end if;
  if v_b.payment_status not in ('paid', 'receipt_uploaded', 'part_paid') then
    raise exception 'Please finish paying for this booking before upgrading.' using errcode = '22023';
  end if;

  select * into v_old from public.plans where id = v_b.plan_id;
  select * into v_plan from public.plans where id = p_plan_id and active;
  if not found then raise exception 'This plan is not available.' using errcode = 'P0002'; end if;
  select * into v_term from public.terms where id = v_b.term_id;
  select * into v_student from public.students where id = v_b.student_id;
  if v_plan.term_id <> v_b.term_id then raise exception 'Choose a plan in the same term.' using errcode = '22023'; end if;
  if v_term.ends_on < (now() at time zone 'Australia/Brisbane')::date then raise exception '% has finished.', v_term.name using errcode = '22023'; end if;
  if v_old.id is not null and v_plan.program <> v_old.program then raise exception 'Choose a plan in the same program.' using errcode = '22023'; end if;
  if v_plan.price_cents <= v_b.base_cents then raise exception 'Choose a bigger plan to upgrade.' using errcode = '22023'; end if;


  -- Class count: the classes already booked plus the new ones must fit the new plan.
  select count(*) into v_have from public.enrolments where booking_id = v_b.id and status = 'enrolled';
  if v_add <> (select count(distinct x) from unnest(p_add_class_ids) x) then
    raise exception 'Each class can only be chosen once.' using errcode = '22023';
  end if;
  if v_plan.classes_per_week is not null and v_have + v_add <> v_plan.classes_per_week then
    raise exception 'The % includes % class(es) a week. Add % more.', v_plan.name, v_plan.classes_per_week, greatest(v_plan.classes_per_week - v_have, 0) using errcode = '22023';
  end if;
  if v_plan.classes_per_week is null and v_have + v_add > coalesce(v_plan.max_classes_per_week, 14) then
    raise exception 'The % allows up to % classes a week.', v_plan.name, coalesce(v_plan.max_classes_per_week, 14) using errcode = '22023';
  end if;

  for v_class in select * from public.classes where id = any (p_add_class_ids) order by id for update loop
    if v_class.term_id <> v_term.id or not v_class.is_published then
      raise exception 'One of the classes is not available this term.' using errcode = 'P0002';
    end if;
    if v_class.program <> v_plan.program then raise exception '% is not part of the %.', v_class.name, v_plan.name using errcode = '22023'; end if;
    if v_class.invite_only and not exists (select 1 from public.squad_invites where student_id = v_student.id) then
      raise exception '% is invite only.', v_class.name using errcode = '42501';
    end if;
    if cardinality(v_class.levels) > 0 and not (coalesce(v_student.level, '') = any (v_class.levels)) then
      raise exception '% is not suitable for % (level: %).', v_class.name, v_student.full_name, coalesce(v_student.level, 'not set') using errcode = '22023';
    end if;
    if exists (select 1 from public.enrolments where class_id = v_class.id and student_id = v_student.id and status <> 'withdrawn') then
      raise exception '% is already booked into %.', v_student.full_name, v_class.name using errcode = '23505';
    end if;
    select count(*) into v_used from public.enrolments where class_id = v_class.id and status = 'enrolled';
    if v_used >= v_class.capacity then
      raise exception '% is full. Please choose another class.', v_class.name using errcode = '23514';
    end if;
  end loop;
  if (select count(*) from public.classes where id = any (p_add_class_ids)) <> v_add then
    raise exception 'One of the classes is not available this term.' using errcode = 'P0002';
  end if;

  -- New price: the early bird stays if the original booking had it; sibling position is kept.
  if v_plan.early_bird and (v_b.early_bird_cents > 0 or (v_term.early_bird_deadline is not null and (now() at time zone 'Australia/Brisbane')::date <= v_term.early_bird_deadline)) then
    v_eb := v_term.early_bird_cents;
  end if;
  if v_plan.sibling_discount then
    v_sib := case when v_b.sibling_position = 2 then v_term.sibling2_cents when v_b.sibling_position >= 3 then v_term.sibling3_cents else 0 end;
  end if;
  v_eb := least(v_eb, v_plan.price_cents);
  v_sib := least(v_sib, v_plan.price_cents - v_eb);
  v_total := v_plan.price_cents - v_eb - v_sib;
  v_due := greatest(v_total - v_b.total_cents, 0);
  if p_payment_method not in ('card', 'bank', 'playon', 'playon-bank') then
    raise exception 'Choose a payment method.' using errcode = '22023';
  end if;
  if v_due > 0 and p_payment_method = 'card' and v_b.payment_status <> 'paid' then
    raise exception 'Card payment for an upgrade is available once your original payment is approved. Please pay the difference by bank transfer.' using errcode = '22023';
  end if;
  if v_due > 0 and p_payment_method <> 'card' and coalesce(array_length(p_files, 1), 0) = 0 then
    raise exception 'Upload your payment receipt for the difference.' using errcode = '22023';
  end if;
  if v_due > 0 and p_payment_method in ('playon', 'playon-bank') and coalesce(btrim(p_voucher), '') = '' then
    raise exception 'Enter your PlayOn voucher number.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_files) f where f !~ '^bookings/[0-9a-f-]{36}/[^/]+$') then
    raise exception 'Invalid upload.' using errcode = '22023';
  end if;
  v_pay := case when v_due = 0 then v_b.payment_status when p_payment_method = 'card' then 'pending' else 'receipt_uploaded' end;

  insert into public.audit_log (actor_id, action, entity, entity_id, before, after, reason)
  values (auth.uid(), 'booking.upgraded', 'booking', v_b.id::text,
          jsonb_build_object('plan', v_b.plan_name, 'total_cents', v_b.total_cents, 'payment_status', v_b.payment_status),
          jsonb_build_object('plan', v_plan.name, 'total_cents', v_total, 'due_cents', v_due, 'method', p_payment_method, 'added_classes', p_add_class_ids),
          'Upgraded by parent');

  update public.bookings set
    plan_id = v_plan.id,
    plan_name = v_plan.name,
    lessons = v_plan.lessons,
    base_cents = v_plan.price_cents,
    early_bird_cents = v_eb,
    sibling_cents = v_sib,
    total_cents = v_total,
    payment_status = v_pay,
    -- The old Square order is settled; a card upgrade gets a new order for the difference.
    square_order_id = null,
    voucher = coalesce(nullif(btrim(p_voucher), ''), voucher),
    files = files || coalesce(p_files, '{}'),
    admin_notes = left(concat_ws(E'\n', admin_notes,
      format('Upgraded from %s to %s on %s: $%s due by %s.', v_b.plan_name, v_plan.name,
             to_char(now() at time zone 'Australia/Brisbane', 'DD Mon YYYY'), to_char(v_due / 100.0, 'FM999990.00'), p_payment_method)), 2000)
  where id = v_b.id;

  insert into public.enrolments (class_id, student_id, status, booking_id)
  select x, v_student.id, 'enrolled', v_b.id from unnest(p_add_class_ids) x;

  return query select v_b.id, v_due;
end;
$$;

-- ---------------------------------------------------------------------------
-- Class credits: one row per cancelled session; filled in when used for a make-up.
-- ---------------------------------------------------------------------------
create table public.class_credits (
  id               uuid primary key default gen_random_uuid(),
  booking_id       uuid not null references public.bookings (id) on delete cascade,
  student_id       uuid not null references public.students (id) on delete cascade,
  term_id          uuid not null references public.terms (id) on delete cascade,
  class_id         uuid not null references public.classes (id) on delete cascade,
  missed_on        date not null,
  makeup_class_id  uuid references public.classes (id) on delete set null,
  makeup_on        date,
  created_at       timestamptz not null default now(),
  used_at          timestamptz,
  unique (booking_id, class_id, missed_on),
  check ((makeup_class_id is null) = (makeup_on is null))
);
create index class_credits_session_idx on public.class_credits (class_id, missed_on);
create index class_credits_makeup_idx on public.class_credits (makeup_class_id, makeup_on);
create unique index class_credits_one_makeup on public.class_credits (student_id, makeup_class_id, makeup_on) where makeup_class_id is not null;

alter table public.class_credits enable row level security;
create policy "credits: parent or admin read" on public.class_credits
  for select to authenticated
  using (public.is_admin() or exists (select 1 from public.bookings b where b.id = booking_id and b.parent_id = auth.uid()));
create policy "credits: admin write" on public.class_credits
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Start time of a class on a date, in Brisbane time.
create function public.session_starts_at(p_class public.classes, p_date date)
returns timestamptz
language sql
stable
as $$
  select (p_date + p_class.start_time) at time zone 'Australia/Brisbane';
$$;

-- Places taken in one session: regular enrolments, minus cancelled sessions, plus make-ups.
create function public.session_taken(p_class_id uuid, p_date date)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select (select count(*) from public.enrolments where class_id = p_class_id and status = 'enrolled')::int
       - (select count(*) from public.class_credits where class_id = p_class_id and missed_on = p_date)::int
       + (select count(*) from public.class_credits where makeup_class_id = p_class_id and makeup_on = p_date)::int;
$$;

-- Per-session adjustments for a term (counts only), for the make-up picker.
create function public.session_adjustments(p_term_id uuid)
returns table (class_id uuid, session_date date, cancelled integer, makeups integer)
language sql
stable
security definer
set search_path = public
as $$
  select x.class_id, x.d, sum(x.cancelled)::int, sum(x.makeups)::int from (
    select class_id, missed_on as d, 1 as cancelled, 0 as makeups from public.class_credits where term_id = p_term_id
    union all
    select makeup_class_id, makeup_on, 0, 1 from public.class_credits where term_id = p_term_id and makeup_class_id is not null
  ) x
  group by x.class_id, x.d;
$$;

-- Cancel one session of a booked class (at least 24 hours before) for a class credit.
create function public.cancel_class_session(p_booking_id uuid, p_class_id uuid, p_date date)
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
  if public.session_starts_at(v_class, p_date) < now() + interval '24 hours' then
    raise exception 'Classes can only be cancelled at least 24 hours before they start.' using errcode = '22023';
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

-- Use a class credit to book a make-up session in a class with a free place (same term).
create function public.book_makeup(p_credit_id uuid, p_class_id uuid, p_date date)
returns public.class_credits
language plpgsql
security definer
set search_path = public
as $$
declare
  v_credit public.class_credits;
  v_b public.bookings;
  v_term public.terms;
  v_student public.students;
  v_class public.classes;
  v_missed public.classes;
begin
  select c.* into v_credit from public.class_credits c join public.bookings b on b.id = c.booking_id
   where c.id = p_credit_id and b.parent_id = auth.uid() for update of c;
  if not found then raise exception 'Credit not found.' using errcode = 'P0002'; end if;
  if v_credit.makeup_class_id is not null then raise exception 'This credit has already been used.' using errcode = '22023'; end if;
  select * into v_b from public.bookings where id = v_credit.booking_id;
  if v_b.status not in ('reserved', 'confirmed') then raise exception 'This booking is not active.' using errcode = '22023'; end if;
  select * into v_term from public.terms where id = v_credit.term_id;
  select * into v_student from public.students where id = v_credit.student_id;
  select * into v_missed from public.classes where id = v_credit.class_id;

  -- Lock the class so two families can't take the last place at once.
  select * into v_class from public.classes where id = p_class_id for update;
  if not found or v_class.term_id <> v_term.id or not v_class.is_published then
    raise exception 'This class is not available.' using errcode = 'P0002';
  end if;
  if v_class.program <> v_missed.program then raise exception 'Choose a class in the same program.' using errcode = '22023'; end if;
  if v_class.invite_only and not exists (select 1 from public.squad_invites where student_id = v_student.id) then
    raise exception '% is invite only.', v_class.name using errcode = '42501';
  end if;
  if cardinality(v_class.levels) > 0 and not (coalesce(v_student.level, '') = any (v_class.levels)) then
    raise exception '% is not suitable for % (level: %).', v_class.name, v_student.full_name, coalesce(v_student.level, 'not set') using errcode = '22023';
  end if;
  if p_date < v_term.starts_on or p_date > v_term.ends_on or extract(dow from p_date) <> v_class.day_of_week then
    raise exception 'There is no class on that date.' using errcode = '22023';
  end if;
  if public.session_starts_at(v_class, p_date) < now() then
    raise exception 'That session has already started.' using errcode = '22023';
  end if;
  if exists (select 1 from public.enrolments where class_id = p_class_id and student_id = v_student.id and status = 'enrolled')
     and not exists (select 1 from public.class_credits where student_id = v_student.id and class_id = p_class_id and missed_on = p_date) then
    raise exception '% is already in % that day.', v_student.full_name, v_class.name using errcode = '23505';
  end if;
  if exists (select 1 from public.class_credits where student_id = v_student.id and makeup_class_id = p_class_id and makeup_on = p_date) then
    raise exception '% already has a make-up in that session.', v_student.full_name using errcode = '23505';
  end if;
  if public.session_taken(p_class_id, p_date) >= v_class.capacity then
    raise exception 'That session is full. Please choose another.' using errcode = '23514';
  end if;

  update public.class_credits set makeup_class_id = p_class_id, makeup_on = p_date, used_at = now()
   where id = v_credit.id returning * into v_credit;
  return v_credit;
end;
$$;

-- Cancel a booked make-up (at least 24 hours before); the credit can be used again.
create function public.cancel_makeup(p_credit_id uuid)
returns public.class_credits
language plpgsql
security definer
set search_path = public
as $$
declare
  v_credit public.class_credits;
  v_class public.classes;
begin
  select c.* into v_credit from public.class_credits c join public.bookings b on b.id = c.booking_id
   where c.id = p_credit_id and (b.parent_id = auth.uid() or public.is_admin()) for update of c;
  if not found then raise exception 'Credit not found.' using errcode = 'P0002'; end if;
  if v_credit.makeup_class_id is null then raise exception 'No make-up is booked with this credit.' using errcode = '22023'; end if;
  select * into v_class from public.classes where id = v_credit.makeup_class_id;
  if not public.is_admin() and public.session_starts_at(v_class, v_credit.makeup_on) < now() + interval '24 hours' then
    raise exception 'Make-ups can only be changed at least 24 hours before they start.' using errcode = '22023';
  end if;
  update public.class_credits set makeup_class_id = null, makeup_on = null, used_at = null
   where id = v_credit.id returning * into v_credit;
  return v_credit;
end;
$$;

revoke all on function public.upgrade_booking(uuid, uuid, uuid[], text, text, text[]) from public, anon;
revoke all on function public.cancel_class_session(uuid, uuid, date) from public, anon;
revoke all on function public.book_makeup(uuid, uuid, date) from public, anon;
revoke all on function public.cancel_makeup(uuid) from public, anon;
revoke all on function public.session_taken(uuid, date) from public, anon;
revoke all on function public.session_adjustments(uuid) from public, anon;
grant execute on function public.upgrade_booking(uuid, uuid, uuid[], text, text, text[]) to authenticated;
grant execute on function public.cancel_class_session(uuid, uuid, date) to authenticated;
grant execute on function public.book_makeup(uuid, uuid, date) to authenticated;
grant execute on function public.cancel_makeup(uuid) to authenticated;
grant execute on function public.session_taken(uuid, date) to authenticated;
grant execute on function public.session_adjustments(uuid) to authenticated;
