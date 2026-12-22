-- The plan's own way to records (UFUQLY_BUILD_NOTES.md sections 1 and 5). Like public.shortlist, each
-- function answers only a caller with the server key (SERVER_RECORDS_KEY), so a browser holding the
-- publishable key gets nothing. No web route returns their rows as they are: the server matches the
-- candidates and sends a student only their own shortlist.

-- Every verified scholarship at these levels, for the matcher.
create or replace function public.plan_candidates(p_key text, p_levels text[])
returns table (
  id uuid, name text, provider text, country text, level text, coverage jsonb, deadline date,
  deadline_varies boolean, result_rule text, min_pct numeric, age_max smallint, groups_allowed text,
  fields_of_study text, tests_needed text, official_url text, free_to_apply boolean, last_checked date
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
    select s.id, s.name, s.provider, s.country, s.level, s.coverage, s.deadline, s.deadline_varies,
           s.result_rule, s.min_pct, s.age_max, s.groups_allowed, s.fields_of_study, s.tests_needed,
           s.official_url, s.free_to_apply, s.last_checked
    from public.scholarships s
    where s.verified and not s.is_sample and s.level = any (p_levels);
end;
$$;

-- The records of a saved plan, as they are today: at most 20, the size of a shortlist.
create or replace function public.plan_records(p_key text, p_ids uuid[])
returns table (
  id uuid, name text, provider text, country text, level text, coverage jsonb, deadline date,
  deadline_varies boolean, result_rule text, min_pct numeric, age_max smallint, groups_allowed text,
  fields_of_study text, tests_needed text, official_url text, free_to_apply boolean, last_checked date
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
    select s.id, s.name, s.provider, s.country, s.level, s.coverage, s.deadline, s.deadline_varies,
           s.result_rule, s.min_pct, s.age_max, s.groups_allowed, s.fields_of_study, s.tests_needed,
           s.official_url, s.free_to_apply, s.last_checked
    from public.scholarships s
    where s.verified and not s.is_sample and s.id = any (p_ids[1:20]);
end;
$$;

-- Competitions that can still be entered, for "While you wait" in the Next cycle cards.
create or replace function public.plan_competitions(p_key text)
returns table (
  id uuid, name text, tier text, subject text, eligibility jsonb, deadline date, official_url text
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
    select c.id, c.name, c.tier, c.subject, c.eligibility, c.deadline, c.official_url
    from public.competitions c
    where c.verified and not c.is_sample and c.deadline >= (now() at time zone 'Asia/Karachi')::date;
end;
$$;

-- A shared plan by its unguessable token. It returns no profile id and nothing from the profile; the
-- server cuts it down further before anything reaches a browser.
create or replace function public.shared_plan(p_key text, p_token text)
returns table (items jsonb, result_estimate jsonb)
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
  return query select p.items, p.result_estimate from public.plans p where p.share_token = p_token;
end;
$$;

revoke all on function public.plan_candidates(text, text[]) from public;
revoke all on function public.plan_records(text, uuid[]) from public;
revoke all on function public.plan_competitions(text) from public;
revoke all on function public.shared_plan(text, text) from public;
grant execute on function public.plan_candidates(text, text[]) to anon, authenticated;
grant execute on function public.plan_records(text, uuid[]) to anon, authenticated;
grant execute on function public.plan_competitions(text) to anon, authenticated;
grant execute on function public.shared_plan(text, text) to anon, authenticated;
