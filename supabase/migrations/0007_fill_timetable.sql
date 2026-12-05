-- Fills in any missing weekly sessions for 2027 terms that already had some classes
-- when 0006 ran, and marks the Thursday 7pm class as the invite-only Advanced Squad.
-- Safe to run more than once.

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

update public.classes c
set program = 'advanced', invite_only = true, levels = '{}'
from public.terms t
where c.term_id = t.id
  and t.starts_on >= '2027-01-01'
  and c.day_of_week = 4
  and c.start_time = '19:00'
  and (c.program <> 'advanced' or not c.invite_only);
