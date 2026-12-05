-- Staff notes about a child, kept on the child's profile (staff only; parents never see them).
-- Notes added from a booking page are linked to that booking too. Run after 0006. Safe to re-run.

create table if not exists public.student_notes (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students (id) on delete cascade,
  booking_id  uuid references public.bookings (id) on delete set null,
  author_id   uuid references public.profiles (id) on delete set null default auth.uid(),
  body        text not null check (length(btrim(body)) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index if not exists student_notes_student_idx on public.student_notes (student_id, created_at desc);

alter table public.student_notes enable row level security;
drop policy if exists "student notes: admin only" on public.student_notes;
create policy "student notes: admin only" on public.student_notes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
