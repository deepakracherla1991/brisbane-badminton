-- Brisbane Badminton — admins can delete bookings (migration 0019)
--
-- Admin → Bookings → a booking → "Delete booking" removes it with a note that is emailed to the parent.
-- Its classes, make-ups and class credits go with it (on delete cascade), freed places are offered to
-- the waiting list, and the audit log keeps a record of what was deleted and why.
-- Run after 0018. Safe to run more than once.

drop policy if exists "bookings: admin delete" on public.bookings;
create policy "bookings: admin delete" on public.bookings
  for delete to authenticated
  using (public.is_admin());
