-- Holiday camps can be booked through the enrolment form.
-- Run this once in the Supabase SQL editor, after 0004_members_only_enrolment.sql.

alter table public.enrolment_applications drop constraint enrolment_applications_program_check;
alter table public.enrolment_applications
  add constraint enrolment_applications_program_check check (program in ('kids', 'advanced', 'trial', 'camp'));
