-- Academy booking system, phase 1 (developer specification v1.0, sections 02–04 and 07).
-- Terms with a lifecycle, editable plans, classes with level and invite rules,
-- bookings with a price snapshot, server-side pricing, capacity and a waiting list, and an audit log.
-- Run this once in the Supabase SQL editor, after 0005_holiday_camps.sql.

-- ---------------------------------------------------------------------------
-- Terms: Draft -> Open -> Closed -> Archived, plus discount settings
-- ---------------------------------------------------------------------------
alter table public.terms
  add column status              text not null default 'draft' check (status in ('draft', 'open', 'closed', 'archived')),
  add column early_bird_cents    integer not null default 2500 check (early_bird_cents >= 0),
  add column early_bird_deadline date,
  add column sibling2_cents      integer not null default 2500 check (sibling2_cents >= 0),
  add column sibling3_cents      integer not null default 5000 check (sibling3_cents >= 0);

update public.terms set status = case when is_active then 'open' when ends_on < current_date then 'archived' else 'closed' end;

-- Only one term is open for parent enrolment at a time.
create unique index terms_one_open on public.terms ((status)) where status = 'open';

-- Keep the older is_active flag in step with the status.
create function public.terms_sync_active()
returns trigger
language plpgsql
as $$
begin
  new.is_active := new.status = 'open';
  return new;
end;
$$;
create trigger terms_sync_active
  before insert or update on public.terms
  for each row execute function public.terms_sync_active();

-- ---------------------------------------------------------------------------
-- Plans (per term, editable by admin)
-- ---------------------------------------------------------------------------
create table public.plans (
  id                    uuid primary key default gen_random_uuid(),
  term_id               uuid not null references public.terms (id) on delete cascade,
  program               text not null default 'kids' check (program in ('kids', 'advanced')),
  name                  text not null check (length(btrim(name)) between 1 and 80),
  description           text check (length(description) <= 300),
  price_cents           integer not null check (price_cents >= 0),
  lessons               integer not null check (lessons > 0),
  -- Classes a week the parent must choose. Null = flexible, from 1 to max_classes_per_week.
  classes_per_week      integer check (classes_per_week between 1 and 14),
  max_classes_per_week  integer check (max_classes_per_week between 1 and 14),
  makeup_limit          integer not null default 2 check (makeup_limit between 0 and 10),
  sibling_discount      boolean not null default true,
  early_bird            boolean not null default true,
  is_main               boolean not null default false,
  active                boolean not null default true,
  sort_order            integer not null default 0,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index plans_term_idx on public.plans (term_id, sort_order);
create trigger plans_touch before update on public.plans for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Classes: allowed student levels and invite-only classes
-- ---------------------------------------------------------------------------
alter table public.classes
  add column levels      text[] not null default '{}', -- student levels allowed; empty = all levels
  add column invite_only boolean not null default false;

-- ---------------------------------------------------------------------------
-- Students: stable sibling order (only admins may change it) and squad invitations
-- ---------------------------------------------------------------------------
alter table public.students
  add column sibling_order integer check (sibling_order between 1 and 20),
  add column active        boolean not null default true,
  add column photo_consent boolean;

create function public.students_guard()
returns trigger
language plpgsql
as $$
begin
  if new.sibling_order is distinct from old.sibling_order and not public.is_admin() then
    raise exception 'Only the academy can change the family order.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger students_guard before update on public.students for each row execute function public.students_guard();
create policy "students: admin update" on public.students
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create table public.squad_invites (
  student_id  uuid primary key references public.students (id) on delete cascade,
  invited_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
alter table public.squad_invites enable row level security;
create policy "squad invites: owner or admin read" on public.squad_invites
  for select to authenticated using (
    public.is_admin() or exists (select 1 from public.students s where s.id = student_id and s.owner_id = auth.uid())
  );
create policy "squad invites: admin write" on public.squad_invites
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Bookings: one child, one plan, one term, with a price snapshot
-- ---------------------------------------------------------------------------
create table public.bookings (
  id                uuid primary key default gen_random_uuid(),
  reference         text not null unique check (reference ~ '^BB-[A-Z0-9]{2,6}-[A-Z0-9]{5}$'),
  parent_id         uuid not null references public.profiles (id) on delete restrict,
  student_id        uuid not null references public.students (id) on delete restrict,
  term_id           uuid not null references public.terms (id) on delete restrict,
  plan_id           uuid references public.plans (id) on delete set null,
  status            text not null check (status in ('pending_payment', 'reserved', 'confirmed', 'waitlisted', 'offered', 'cancelled', 'expired', 'completed')),
  -- Price snapshot: later plan edits never change what was charged.
  plan_name         text not null,
  lessons           integer not null,
  base_cents        integer not null check (base_cents >= 0),
  early_bird_cents  integer not null default 0 check (early_bird_cents >= 0),
  sibling_cents     integer not null default 0 check (sibling_cents >= 0),
  total_cents       integer not null check (total_cents >= 0),
  sibling_position  integer not null,
  payment_method    text not null check (payment_method in ('card', 'bank', 'playon', 'playon-bank')),
  payment_status    text not null default 'pending' check (payment_status in ('pending', 'processing', 'receipt_uploaded', 'part_paid', 'paid', 'failed', 'refunded', 'partially_refunded')),
  voucher           text check (length(voucher) <= 60),
  files             text[] not null default '{}',
  square_order_id   text,
  square_payment_id text,
  paid_cents        integer not null default 0 check (paid_cents >= 0),
  paid_at           timestamptz,
  admin_notes       text check (length(admin_notes) <= 2000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index bookings_parent_idx on public.bookings (parent_id, created_at desc);
create index bookings_term_idx on public.bookings (term_id, status);
create index bookings_order_idx on public.bookings (square_order_id);
create trigger bookings_touch before update on public.bookings for each row execute function public.touch_updated_at();

alter table public.bookings enable row level security;
create policy "bookings: parent or admin read" on public.bookings
  for select to authenticated using (parent_id = auth.uid() or public.is_admin());
create policy "bookings: admin update" on public.bookings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
-- Parents create bookings only through create_booking().

-- Each class place in a booking is an enrolment row (capacity and duplicates are enforced there).
alter table public.enrolments add column booking_id uuid references public.bookings (id) on delete cascade;
create index enrolments_booking_idx on public.enrolments (booking_id);

-- ---------------------------------------------------------------------------
-- Audit log for sensitive admin changes
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  entity      text not null,
  entity_id   text,
  before      jsonb,
  after       jsonb,
  reason      text check (length(reason) <= 500),
  created_at  timestamptz not null default now()
);
alter table public.audit_log enable row level security;
create policy "audit: admin read" on public.audit_log for select to authenticated using (public.is_admin());
create policy "audit: admin insert" on public.audit_log
  for insert to authenticated with check (public.is_admin() and actor_id = auth.uid());

-- RLS for plans
alter table public.plans enable row level security;
create policy "plans: read" on public.plans for select to anon, authenticated using (active or public.is_admin());
create policy "plans: admin write" on public.plans for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Pricing (server is the authority; the browser only displays this)
-- ---------------------------------------------------------------------------

-- Position of a child in their family: by the admin-set order, then the order they were added.
create function public.sibling_position(p_student_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select pos from (
    select s.id, row_number() over (order by coalesce(s.sibling_order, 1000), s.created_at, s.id)::int as pos
    from public.students s
    where s.owner_id = (select owner_id from public.students where id = p_student_id) and s.active
  ) ranked
  where id = p_student_id;
$$;

-- Price for one child on one plan: base - early bird - sibling discount, never below $0.
create function public.booking_quote(p_plan_id uuid, p_student_id uuid)
returns table (base_cents integer, early_bird_cents integer, sibling_cents integer, total_cents integer, sibling_position integer)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_plan public.plans;
  v_term public.terms;
  v_pos int;
  v_eb int := 0;
  v_sib int := 0;
begin
  if not public.is_admin() and not exists (select 1 from public.students where id = p_student_id and owner_id = auth.uid()) then
    raise exception 'Student not found.' using errcode = 'P0002';
  end if;
  select * into v_plan from public.plans where id = p_plan_id;
  if not found then raise exception 'Plan not found.' using errcode = 'P0002'; end if;
  select * into v_term from public.terms where id = v_plan.term_id;
  v_pos := coalesce(public.sibling_position(p_student_id), 1);
  if v_plan.early_bird and v_term.early_bird_deadline is not null
     and (now() at time zone 'Australia/Brisbane')::date <= v_term.early_bird_deadline then
    v_eb := v_term.early_bird_cents;
  end if;
  if v_plan.sibling_discount then
    v_sib := case when v_pos = 2 then v_term.sibling2_cents when v_pos >= 3 then v_term.sibling3_cents else 0 end;
  end if;
  v_eb := least(v_eb, v_plan.price_cents);
  v_sib := least(v_sib, v_plan.price_cents - v_eb);
  return query select v_plan.price_cents, v_eb, v_sib, v_plan.price_cents - v_eb - v_sib, v_pos;
end;
$$;

-- Unpaid card bookings hold their places for 30 minutes, then the places are released.
create function public.expire_booking_holds()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  with expired as (
    update public.bookings
       set status = 'expired'
     where status = 'pending_payment'
       and payment_status in ('pending', 'failed')
       and created_at < now() - interval '30 minutes'
    returning id
  )
  update public.enrolments e set status = 'withdrawn'
    from expired x
   where e.booking_id = x.id and e.status <> 'withdrawn';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Create a booking (one child, one plan, the chosen classes) atomically.
-- ---------------------------------------------------------------------------
create function public.create_booking(
  p_plan_id uuid,
  p_student_id uuid,
  p_class_ids uuid[],
  p_payment_method text,
  p_voucher text default null,
  p_files text[] default '{}'
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan public.plans;
  v_term public.terms;
  v_student public.students;
  v_quote record;
  v_class public.classes;
  v_count int := coalesce(array_length(p_class_ids, 1), 0);
  v_full boolean := false;
  v_used int;
  v_booking public.bookings;
  v_ref text;
  v_status text;
  v_pay text;
begin
  if auth.uid() is null then
    raise exception 'Please sign in to book.' using errcode = '28000';
  end if;
  select * into v_student from public.students where id = p_student_id and owner_id = auth.uid() and active;
  if not found then raise exception 'Child not found.' using errcode = 'P0002'; end if;

  select * into v_plan from public.plans where id = p_plan_id and active;
  if not found then raise exception 'This plan is not available.' using errcode = 'P0002'; end if;
  select * into v_term from public.terms where id = v_plan.term_id;
  if v_term.status <> 'open' then
    raise exception 'Enrolments for % are closed.', v_term.name using errcode = 'P0001';
  end if;

  if p_payment_method not in ('card', 'bank', 'playon', 'playon-bank') then
    raise exception 'Choose a payment method.' using errcode = '22023';
  end if;
  if p_payment_method <> 'card' and coalesce(array_length(p_files, 1), 0) = 0 then
    raise exception 'Upload your payment receipt or PlayOn voucher.' using errcode = '22023';
  end if;
  if p_payment_method in ('playon', 'playon-bank') and coalesce(btrim(p_voucher), '') = '' then
    raise exception 'Enter your PlayOn voucher number.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_files) f where f !~ '^bookings/[0-9a-f-]{36}/[^/]+$') then
    raise exception 'Invalid upload.' using errcode = '22023';
  end if;

  -- Number of classes must match the plan.
  if v_count <> (select count(distinct x) from unnest(p_class_ids) x) then
    raise exception 'Each class can only be chosen once.' using errcode = '22023';
  end if;
  if v_plan.classes_per_week is not null and v_count <> v_plan.classes_per_week then
    raise exception 'The % includes % class(es) a week. Choose exactly %.', v_plan.name, v_plan.classes_per_week, v_plan.classes_per_week using errcode = '22023';
  end if;
  if v_plan.classes_per_week is null and (v_count < 1 or v_count > coalesce(v_plan.max_classes_per_week, 14)) then
    raise exception 'Choose between 1 and % classes for the %.', coalesce(v_plan.max_classes_per_week, 14), v_plan.name using errcode = '22023';
  end if;

  if v_plan.program = 'advanced' and not exists (select 1 from public.squad_invites where student_id = p_student_id) then
    raise exception '% needs an invitation from a coach to join the %.', v_student.full_name, v_plan.name using errcode = '42501';
  end if;

  perform public.expire_booking_holds();

  -- Lock the classes in a fixed order so two parents can't take the last place at once.
  for v_class in
    select * from public.classes where id = any (p_class_ids) order by id for update
  loop
    if v_class.term_id <> v_term.id or not v_class.is_published then
      raise exception 'One of the classes is not available this term.' using errcode = 'P0002';
    end if;
    if v_class.program <> v_plan.program then
      raise exception '% is not part of the %.', v_class.name, v_plan.name using errcode = '22023';
    end if;
    if v_class.invite_only and not exists (select 1 from public.squad_invites where student_id = p_student_id) then
      raise exception '% is invite only.', v_class.name using errcode = '42501';
    end if;
    if cardinality(v_class.levels) > 0 and not (coalesce(v_student.level, '') = any (v_class.levels)) then
      raise exception '% is not suitable for % (level: %).', v_class.name, v_student.full_name, coalesce(v_student.level, 'not set') using errcode = '22023';
    end if;
    if exists (select 1 from public.enrolments where class_id = v_class.id and student_id = p_student_id and status <> 'withdrawn') then
      raise exception '% is already booked into %.', v_student.full_name, v_class.name using errcode = '23505';
    end if;
    select count(*) into v_used from public.enrolments where class_id = v_class.id and status = 'enrolled';
    if v_used >= v_class.capacity then v_full := true; end if;
  end loop;
  if (select count(*) from public.classes where id = any (p_class_ids)) <> v_count then
    raise exception 'One of the classes is not available this term.' using errcode = 'P0002';
  end if;

  select * into v_quote from public.booking_quote(p_plan_id, p_student_id);

  v_status := case when v_full then 'waitlisted' when p_payment_method = 'card' then 'pending_payment' else 'reserved' end;
  v_pay := case when p_payment_method <> 'card' then 'receipt_uploaded' else 'pending' end;

  loop
    v_ref := 'BB-' || upper(substr(regexp_replace(v_term.name, '[^A-Za-z0-9]', '', 'g'), 1, 1))
             || coalesce(substring(v_term.name from '([0-9])'), '')
             || right(coalesce(substring(v_term.name from '(20[0-9]{2})'), ''), 2)
             || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
    exit when v_ref ~ '^BB-[A-Z0-9]{2,6}-[A-Z0-9]{5}$' and not exists (select 1 from public.bookings where reference = v_ref);
  end loop;

  insert into public.bookings (
    reference, parent_id, student_id, term_id, plan_id, status, plan_name, lessons,
    base_cents, early_bird_cents, sibling_cents, total_cents, sibling_position,
    payment_method, payment_status, voucher, files
  ) values (
    v_ref, auth.uid(), p_student_id, v_term.id, v_plan.id, v_status, v_plan.name, v_plan.lessons,
    v_quote.base_cents, v_quote.early_bird_cents, v_quote.sibling_cents, v_quote.total_cents, v_quote.sibling_position,
    p_payment_method, v_pay, nullif(btrim(p_voucher), ''), coalesce(p_files, '{}')
  ) returning * into v_booking;

  insert into public.enrolments (class_id, student_id, status, booking_id)
  select x, p_student_id, case when v_full then 'waitlisted' else 'enrolled' end, v_booking.id
  from unnest(p_class_ids) x;

  return v_booking;
end;
$$;

-- Parent cancels a booking that hasn't been paid for yet (frees the places).
create function public.cancel_booking(p_booking_id uuid)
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
  if not public.is_admin() and (v_booking.payment_status in ('paid', 'part_paid') or v_booking.status not in ('pending_payment', 'reserved', 'waitlisted', 'offered')) then
    raise exception 'Paid bookings can only be cancelled by the academy. Please email us.' using errcode = '42501';
  end if;
  update public.bookings set status = 'cancelled' where id = p_booking_id returning * into v_booking;
  update public.enrolments set status = 'withdrawn' where booking_id = p_booking_id and status <> 'withdrawn';
  return v_booking;
end;
$$;

-- Places used per class (counts only), for the class picker.
create function public.class_places(p_term_id uuid)
returns table (class_id uuid, capacity integer, enrolled integer, waitlisted integer)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.capacity,
         count(e.id) filter (where e.status = 'enrolled')::int,
         count(e.id) filter (where e.status = 'waitlisted')::int
  from public.classes c
  left join public.enrolments e on e.class_id = c.id
  where c.term_id = p_term_id and (c.is_published or public.is_admin())
  group by c.id;
$$;

revoke all on function public.create_booking(uuid, uuid, uuid[], text, text, text[]) from public, anon;
revoke all on function public.cancel_booking(uuid) from public, anon;
revoke all on function public.booking_quote(uuid, uuid) from public, anon;
revoke all on function public.expire_booking_holds() from public, anon;
revoke all on function public.sibling_position(uuid) from public, anon, authenticated;
grant execute on function public.create_booking(uuid, uuid, uuid[], text, text, text[]) to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;
grant execute on function public.booking_quote(uuid, uuid) to authenticated;
grant execute on function public.expire_booking_holds() to authenticated;
grant execute on function public.class_places(uuid) to anon, authenticated;

-- Receipt uploads for bookings go in the same private bucket, under bookings/<uuid>/.
create policy "booking uploads: members can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'enrolment-uploads' and (storage.foldername(name))[1] = 'bookings');

-- ---------------------------------------------------------------------------
-- 2027 terms, default plans and the weekly timetable
-- ---------------------------------------------------------------------------
insert into public.terms (name, starts_on, ends_on, status)
select v.name, v.starts_on::date, v.ends_on::date, 'draft'
from (values
  ('Term 1 2027', '2027-01-27', '2027-03-25'),
  ('Term 2 2027', '2027-04-12', '2027-06-25'),
  ('Term 3 2027', '2027-07-12', '2027-09-17'),
  ('Term 4 2027', '2027-10-05', '2027-12-10')
) as v(name, starts_on, ends_on)
where not exists (select 1 from public.terms t where t.starts_on = v.starts_on::date);

-- Open Term 1 2027 (closes any other open term).
update public.terms set status = 'closed' where status = 'open' and starts_on <> '2027-01-27';
update public.terms set status = 'open' where starts_on = '2027-01-27';

insert into public.plans (term_id, program, name, description, price_cents, lessons, classes_per_week, max_classes_per_week, makeup_limit, sibling_discount, early_bird, is_main, active, sort_order)
select t.id, p.program, p.name, p.description, p.price, p.lessons, p.per_week, p.max_week, p.makeups, p.sibling, p.eb, p.main, p.active, p.sort
from public.terms t
cross join (values
  ('kids', 'Starter Plan', '4 lessons · No makeup lessons · PlayOn voucher accepted with no extra fee', 20000, 4, 1, null::int, 0, false, false, false, true, 10),
  ('kids', 'Foundation Plan', '10 lessons · 1 lesson per week', 42500, 10, 1, null, 2, true, true, true, true, 20),
  ('kids', 'Development Plan', '20 lessons · 2 lessons per week', 75000, 20, 2, null, 2, true, true, false, true, 30),
  ('kids', 'Performance Plan', '30 lessons · 3 lessons per week', 95000, 30, 3, null, 2, true, true, false, true, 40),
  ('kids', 'Elite Plan', 'Up to 70 training sessions · 4 or more classes per week', 110000, 70, null, 7, 2, true, true, false, true, 50),
  ('kids', 'Foundation Double Term', '20 lessons across two terms · 1 lesson per week', 80000, 20, 1, null, 2, false, true, false, false, 60),
  ('kids', 'Development Double Term', '40 lessons across two terms · 2 lessons per week', 140000, 40, 2, null, 2, false, true, false, false, 70),
  ('advanced', 'Advanced Squad', '10 lessons · Thursday 7:00pm – 9:00pm · Invite only', 52500, 10, 1, null, 2, true, true, false, true, 80)
) as p(program, name, description, price, lessons, per_week, max_week, makeups, sibling, eb, main, active, sort)
where t.starts_on >= '2027-01-01'
  and not exists (select 1 from public.plans x where x.term_id = t.id);

insert into public.classes (term_id, program, name, level, levels, description, day_of_week, start_time, end_time, capacity, price_cents, sessions, invite_only)
select t.id, c.program, c.name, c.level, c.levels::text[], c.description, c.dow, c.st::time, c.et::time, 6, 0, 10, c.invite
from public.terms t
cross join (values
  ('kids', 'Monday Multi-Level', 'Multi-Level Training (All Levels)', '{}', 'All levels welcome.', 1, '17:00', '19:00', false),
  ('kids', 'Tuesday Beginners', 'New Starter & Beginner', '{New Starter,Beginner,Not Sure}', 'For new starters and beginners.', 2, '17:00', '19:00', false),
  ('kids', 'Wednesday Intermediate', 'Intermediate to Advanced', '{Intermediate,Advanced}', 'For intermediate to advanced players.', 3, '17:00', '19:00', false),
  ('kids', 'Thursday Beginner–Intermediate', 'Beginner to Intermediate', '{Beginner,Intermediate,Not Sure}', 'For beginner to intermediate players.', 4, '17:00', '19:00', false),
  ('advanced', 'Advanced Squad', 'Advanced Squad', '{}', 'Invite only.', 4, '19:00', '21:00', true),
  ('kids', 'Friday Beginner–Intermediate', 'Beginner to Intermediate', '{Beginner,Intermediate,Not Sure}', 'For beginner to intermediate players.', 5, '17:00', '19:00', false),
  ('kids', 'Saturday Morning Multi-Level', 'Multi-Level Training (All Levels)', '{}', 'All levels welcome.', 6, '10:00', '12:00', false),
  ('kids', 'Saturday Afternoon Beginners', 'New Starter & Beginner', '{New Starter,Beginner,Not Sure}', 'For new starters and beginners.', 6, '14:00', '16:00', false),
  ('kids', 'Sunday Multi-Level', 'Multi-Level Training (All Levels)', '{}', 'All levels welcome.', 0, '10:00', '12:00', false)
) as c(program, name, level, levels, description, dow, st, et, invite)
where t.starts_on >= '2027-01-01'
  and not exists (select 1 from public.classes x where x.term_id = t.id and x.day_of_week = c.dow and x.start_time = c.st::time);

-- ---------------------------------------------------------------------------
-- Automatic waitlist promotion only applies to older per-class enrolments.
-- Booking waiting lists are offered by the academy (never silently charged).
-- ---------------------------------------------------------------------------
create or replace function public._promote_waitlist(p_class_id uuid)
returns table (enrolment_id uuid, email text, student_name text, class_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_capacity int;
  v_enrolled int;
  v_next uuid;
begin
  select capacity into v_capacity from public.classes where id = p_class_id;
  loop
    select count(*) into v_enrolled from public.enrolments where class_id = p_class_id and status = 'enrolled';
    exit when v_enrolled >= v_capacity;
    select id into v_next from public.enrolments
      where class_id = p_class_id and status = 'waitlisted' and booking_id is null
      order by created_at, id
      limit 1
      for update;
    exit when v_next is null;
    update public.enrolments set status = 'enrolled' where id = v_next;
    return query
      select e.id, p.email, s.full_name, c.name
      from public.enrolments e
      join public.students s on s.id = e.student_id
      join public.profiles p on p.id = s.owner_id
      join public.classes c on c.id = e.class_id
      where e.id = v_next;
    v_next := null;
  end loop;
end;
$$;
revoke all on function public._promote_waitlist(uuid) from public, anon, authenticated;
