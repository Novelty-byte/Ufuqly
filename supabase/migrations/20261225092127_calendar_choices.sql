-- What the student ticked or unticked in "Add to calendar", by "result" or a record's id. Only changes from the plan's own
-- list are kept. The calendar file and the reminder emails both follow it. The student's own policy on plans covers it.
alter table public.plans
  add column calendar_choices jsonb not null default '{}'::jsonb
  constraint plans_calendar_choices_small check (jsonb_typeof(calendar_choices) = 'object' and pg_column_size(calendar_choices) < 16384);
