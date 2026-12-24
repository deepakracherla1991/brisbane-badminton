-- Brisbane Badminton — court hire rates set by admins (migration 0021)
--
-- Admin → Court hire edits the rates shown on /court-hire (and the "from $X" lines on the home and
-- About pages and in the chat assistant). Stored on the settings row from migration 0016 as a list:
--   [{"label": "Off-peak", "price_cents": 1500, "note": "Weekdays, before 2pm"}, ...]
-- Copies in the current rates. Run after 0020 (needs 0016). Safe to run more than once.

alter table public.academy_settings
  add column if not exists court_rates jsonb
  check (court_rates is null or jsonb_typeof(court_rates) = 'array');

insert into public.academy_settings (id) values (true) on conflict (id) do nothing;

update public.academy_settings
set court_rates = '[
  {"label": "Off-peak",  "price_cents": 1500, "note": "Weekdays, before 2pm"},
  {"label": "Afternoon", "price_cents": 2000, "note": "Weekdays, 2pm – 5pm"},
  {"label": "Peak",      "price_cents": 2500, "note": "Weekdays, from 5pm"}
]'::jsonb
where id and court_rates is null;
