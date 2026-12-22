-- Every verified competition, for /compete and the scam check (UFUQLY_BUILD_NOTES.md section 1). Competitions
-- are public listings, but the table stays closed to browsers: like public.plan_competitions, this answers
-- only a caller with the server key (SERVER_RECORDS_KEY), and the web route sends one page at a time.
create or replace function public.competition_list(p_key text)
returns table (
  id uuid, name text, tier text, subject text, run_by text, country text, mode text, eligibility jsonb,
  open_date date, deadline date, contest_dates text, entry_fee text, leads_to text, official_url text,
  last_checked date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not private.server_key_ok(p_key) then
    raise exception 'server key required' using errcode = '42501';
  end if;
  return query
    select c.id, c.name, c.tier, c.subject, c.run_by, c.country, c.mode, c.eligibility, c.open_date,
           c.deadline, c.contest_dates, c.entry_fee, c.leads_to, c.official_url, c.last_checked
    from public.competitions c
    where c.verified and not c.is_sample;
end;
$$;

revoke all on function public.competition_list(text) from public;
grant execute on function public.competition_list(text) to anon, authenticated;
