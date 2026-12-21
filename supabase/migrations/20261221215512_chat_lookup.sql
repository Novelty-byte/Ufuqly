-- Record lookup for side questions in the chat (UFUQLY_BUILD_NOTES.md section 5, step 4).
-- Scholarship rows leave the database only through public.shortlist; competition rows through
-- public.competition_lookup. Both are callable only with the server key (SERVER_RECORDS_KEY), whose
-- SHA-256 hash sits in private.server_keys, so a browser holding the publishable key can't call them.
-- Results: verified, non-sample records whose rare name words match the question, at most 3.

create extension if not exists fuzzystrmatch with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.server_keys (
  name text primary key,
  key_hash bytea not null,
  created_at timestamptz not null default now()
);
alter table private.server_keys enable row level security;
revoke all on table private.server_keys from public, anon, authenticated;

create or replace function private.server_key_ok(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_key is not null and exists (
    select 1 from private.server_keys k
    where k.name = 'records' and k.key_hash = pg_catalog.sha256(pg_catalog.convert_to(p_key, 'UTF8'))
  );
$$;
revoke all on function private.server_key_ok(text) from public, anon, authenticated;

-- How many of a record's rare name words (in at most 6 of the candidates) the question contains,
-- allowing a typo: 1 letter in words of 5+ letters, 2 in words of 8+.
create or replace function private.name_hits(p_query text, p_ids uuid[], p_keys text[])
returns table (id uuid, hits integer)
language sql
stable
set search_path = ''
as $$
  with recs as (
    select u.id, u.key from unnest(p_ids, p_keys) as u(id, key)
  ),
  words as (
    select distinct r.id, w as word
    from recs r, regexp_split_to_table(replace(r.key, '|', ' '), '\s+') as w
    where length(w) >= 3
  ),
  rare as (
    select w.id, w.word from words w
    where (select count(*) from words w2 where w2.word = w.word) <= 6
  ),
  q as (
    select distinct qw from regexp_split_to_table(lower(coalesce(p_query, '')), '\s+') as qw
    where length(qw) >= 3
  )
  select r.id, count(distinct r.word)::integer
  from rare r
  join q on r.word = q.qw
    or (length(q.qw) >= 5 and length(r.word) >= 5
        and extensions.levenshtein(r.word, q.qw) <= case when length(q.qw) >= 8 then 2 else 1 end)
  group by r.id;
$$;
revoke all on function private.name_hits(text, uuid[], text[]) from public, anon, authenticated;

create or replace function public.shortlist(p_key text, p_query text, p_levels text[])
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
declare
  v_ids uuid[];
  v_keys text[];
begin
  if not private.server_key_ok(p_key) then
    raise exception 'server key required' using errcode = '42501';
  end if;
  select array_agg(s.id order by s.id), array_agg(s.match_key order by s.id)
    into v_ids, v_keys
  from public.scholarships s
  where s.verified and not s.is_sample and s.level = any (p_levels);
  return query
    select s.id, s.name, s.provider, s.country, s.level, s.coverage, s.deadline, s.deadline_varies,
           s.result_rule, s.min_pct, s.age_max, s.groups_allowed, s.fields_of_study, s.tests_needed,
           s.official_url, s.free_to_apply, s.last_checked
    from private.name_hits(p_query, v_ids, v_keys) h
    join public.scholarships s on s.id = h.id
    order by h.hits desc, s.name
    limit 3;
end;
$$;

create or replace function public.competition_lookup(p_key text, p_query text)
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
declare
  v_ids uuid[];
  v_keys text[];
begin
  if not private.server_key_ok(p_key) then
    raise exception 'server key required' using errcode = '42501';
  end if;
  select array_agg(c.id order by c.id), array_agg(c.match_key order by c.id)
    into v_ids, v_keys
  from public.competitions c
  where c.verified and not c.is_sample;
  return query
    select c.id, c.name, c.tier, c.subject, c.run_by, c.country, c.mode, c.eligibility, c.open_date,
           c.deadline, c.contest_dates, c.entry_fee, c.leads_to, c.official_url, c.last_checked
    from private.name_hits(p_query, v_ids, v_keys) h
    join public.competitions c on c.id = h.id
    order by h.hits desc, c.name
    limit 3;
end;
$$;

revoke all on function public.shortlist(text, text, text[]) from public;
revoke all on function public.competition_lookup(text, text) from public;
grant execute on function public.shortlist(text, text, text[]) to anon, authenticated;
grant execute on function public.competition_lookup(text, text) to anon, authenticated;
