-- Row level security and table grants (build prompt, security rules).
-- * RLS is on for every table.
-- * Students (anonymous sign-in, so the `authenticated` role) read and write only their own rows.
-- * scholarships, competitions, review_queue and source_pages get no grants and no policies: the
--   browser can never read them. Scholarships leave the database only through the shortlist
--   function, competitions through the paginated /compete server route (both in later phases),
--   and the service role is used only in its three server places.
-- * board_result_history holds public board dates, so everyone may read it; no one may write it
--   from the browser.

alter table public.profiles enable row level security;
alter table public.scholarships enable row level security;
alter table public.competitions enable row level security;
alter table public.board_result_history enable row level security;
alter table public.plans enable row level security;
alter table public.reminders enable row level security;
alter table public.gradbuddy_cache enable row level security;
alter table public.review_queue enable row level security;
alter table public.source_pages enable row level security;

-- Start the browser roles from nothing, here and for tables made later, then grant only what is
-- needed. TRUNCATE ignores RLS, so it is never granted.
revoke all on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;

grant select on public.board_result_history to anon, authenticated;
create policy "board dates are public" on public.board_result_history
  for select to anon, authenticated using (true);

grant select, insert, update, delete on public.profiles, public.plans, public.reminders, public.gradbuddy_cache to authenticated;

create policy "students use their own profile" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "students use their own plan" on public.plans
  for all to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy "students use their own reminders" on public.reminders
  for all to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy "students use their own gradbuddy cache" on public.gradbuddy_cache
  for all to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

-- The trigger function is never called directly.
revoke execute on function public.set_updated_at() from public, anon, authenticated;
