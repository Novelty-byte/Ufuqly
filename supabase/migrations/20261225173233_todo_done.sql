-- What the student ticked off in the scholarships' to-do lists, by step ("result", "papers" or a step of one record). The
-- student's own policy on plans covers it, "Delete my data" removes it with the plan, and shared_plan never returns it.
alter table public.plans
  add column todo_done jsonb not null default '{}'::jsonb
  constraint plans_todo_done_small check (jsonb_typeof(todo_done) = 'object' and pg_column_size(todo_done) < 16384);
