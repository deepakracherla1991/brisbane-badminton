-- Members-only enrolment: parents sign in, pick which of their children to enrol,
-- and their details are remembered for next time.
-- Run this once in the Supabase SQL editor, after 0003_square_payments.sql.

-- Parent details remembered between enrolments.
alter table public.profiles
  add column emergency_contact text check (length(emergency_contact) <= 160),
  add column suburb            text check (length(suburb) <= 80);
grant update (emergency_contact, suburb) on public.profiles to authenticated;

-- Player details remembered for each child.
alter table public.students
  add column gender     text check (length(gender) <= 40),
  add column level      text check (length(level) <= 40),
  add column experience text check (length(experience) <= 60),
  add column medical    text check (length(medical) <= 1000);

-- Each enrolment row is one child; children enrolled together share a group reference
-- (and one Square checkout).
alter table public.enrolment_applications
  add column student_id uuid references public.students (id) on delete set null,
  add column group_ref  text check (group_ref ~ '^BB-[A-Z0-9]{2,6}-[A-Z0-9]{5}$');
create index enrolment_applications_group_idx on public.enrolment_applications (group_ref);
create index enrolment_applications_student_idx on public.enrolment_applications (student_id);

-- Several rows can now share one Square order.
drop index public.enrolment_applications_square_order_idx;
create index enrolment_applications_square_order_idx on public.enrolment_applications (square_order_id);

-- Only signed-in members can enrol, for their own account and their own children.
drop policy "applications: anyone can submit" on public.enrolment_applications;
create policy "applications: members can submit" on public.enrolment_applications
  for insert to authenticated
  with check (
    status = 'new'
    and payment_status = 'pending'
    and admin_notes is null
    and square_payment_id is null
    and paid_at is null
    and user_id = auth.uid()
    and student_id is not null
    and exists (select 1 from public.students s where s.id = student_id and s.owner_id = auth.uid())
  );

drop policy "enrolment uploads: anyone can upload" on storage.objects;
create policy "enrolment uploads: members can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'enrolment-uploads' and (storage.foldername(name))[1] = 'applications');
