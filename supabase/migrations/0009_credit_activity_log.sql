-- Records every class cancellation and make-up change in the audit log, so staff see them in
-- the booking history and in "Recent parent changes" on the admin Bookings page.
-- Run after 0008. Safe to run more than once.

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
    v_action := 'credit.class_cancelled'; v_class := new.class_id; v_date := new.missed_on;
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

drop trigger if exists class_credits_log on public.class_credits;
create trigger class_credits_log
  after insert or update or delete on public.class_credits
  for each row execute function public.log_class_credit();
