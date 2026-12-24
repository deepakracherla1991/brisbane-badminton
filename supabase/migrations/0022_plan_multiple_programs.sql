-- Brisbane Badminton — a plan can belong to several programs (migration 0022)
--
-- Admin → Plans now has a checkbox per program instead of a dropdown. plans.programs holds every
-- program the plan is for; parents can pick classes from any of them. plans.program is kept (set to
-- the first program) so older code and reports still work.
--
-- The booking functions (create_booking, upgrade_booking) are updated in place: a class must be in
-- one of the plan's programs, and an upgrade must share a program with the old plan.
-- Run after 0021. Safe to run more than once.

alter table public.plans add column if not exists programs text[];
update public.plans set programs = array[program] where programs is null or cardinality(programs) = 0;
alter table public.plans alter column programs set not null;

alter table public.plans drop constraint if exists plans_programs_check;
alter table public.plans add constraint plans_programs_check
  check (cardinality(programs) between 1 and 20
         and array_to_string(programs, ',') ~ '^[a-z0-9-]{1,60}(,[a-z0-9-]{1,60})*$');

-- Keep plans.program (the first program) and plans.programs in step.
create or replace function public.plans_sync_programs()
returns trigger language plpgsql as $$
begin
  if new.programs is null or cardinality(new.programs) = 0 then
    new.programs := array[new.program];
  elsif tg_op = 'UPDATE' and new.program is distinct from old.program and new.programs = old.programs then
    -- Only program was changed (older code): follow it.
    new.programs := array[new.program];
  end if;
  new.program := new.programs[1];
  return new;
end $$;

drop trigger if exists plans_sync_programs on public.plans;
create trigger plans_sync_programs before insert or update on public.plans
  for each row execute function public.plans_sync_programs();

create index if not exists plans_programs_idx on public.plans using gin (programs);

-- Update the program checks inside the booking functions.
do $$
declare
  v_fn regprocedure;
  v_def text;
  v_new text;
  v_rule record;
begin
  for v_rule in
    select * from (values
      ('public.create_booking(uuid, uuid, uuid[], text, text, text[])'::text,
       'if v_class.program <> v_plan.program then',
       'if not (v_class.program = any (v_plan.programs)) then'),
      ('public.create_booking(uuid, uuid, uuid[], text, text, text[])',
       'if v_plan.program = ''advanced'' and not exists',
       'if ''advanced'' = all (v_plan.programs) and not exists'),
      ('public.upgrade_booking(uuid, uuid, uuid[], text, text, text[])',
       'if v_class.program <> v_plan.program then',
       'if not (v_class.program = any (v_plan.programs)) then'),
      ('public.upgrade_booking(uuid, uuid, uuid[], text, text, text[])',
       'v_plan.program <> v_old.program then',
       'not (v_plan.programs && v_old.programs) then')
    ) as r(fn, old_text, new_text)
  loop
    v_fn := v_rule.fn::regprocedure;
    v_def := pg_get_functiondef(v_fn);
    if position(v_rule.new_text in v_def) > 0 then
      continue; -- already updated
    end if;
    if position(v_rule.old_text in v_def) = 0 then
      raise exception 'Could not find "%" in %. Ask your developer to update it by hand.', v_rule.old_text, v_rule.fn;
    end if;
    v_new := replace(v_def, v_rule.old_text, v_rule.new_text);
    execute v_new;
  end loop;
end $$;
