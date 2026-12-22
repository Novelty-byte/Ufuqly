-- Phase 5: the US path and reminders (UFUQLY_BUILD_NOTES.md section 1).

-- A plan's records now carry the college's IPEDS id, for the GradBuddy card on US records.
drop function public.plan_records(text, uuid[]);
create function public.plan_records(p_key text, p_ids uuid[])
returns table (
  id uuid, name text, provider text, country text, level text, coverage jsonb, deadline date,
  deadline_varies boolean, result_rule text, min_pct numeric, age_max smallint, groups_allowed text,
  fields_of_study text, tests_needed text, official_url text, free_to_apply boolean, last_checked date,
  college_unitid text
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
           s.official_url, s.free_to_apply, s.last_checked, s.college_unitid
    from public.scholarships s
    where s.verified and not s.is_sample and s.id = any (p_ids[1:20]);
end;
$$;
revoke all on function public.plan_records(text, uuid[]) from public;
grant execute on function public.plan_records(text, uuid[]) to anon, authenticated;

-- GradBuddy's college and majors lists: public data, the same for every student, kept for a day and then
-- asked for again with their ETag. Only the server reads and writes them, with the server key.
create table public.gradbuddy_lists (
  path text primary key,
  etag text,
  body jsonb not null,
  fetched_at timestamptz not null default now()
);
alter table public.gradbuddy_lists enable row level security;
revoke all on public.gradbuddy_lists from anon, authenticated;

create function public.gradbuddy_list(p_key text, p_path text)
returns table (etag text, body jsonb, fetched_at timestamptz)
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
  return query select l.etag, l.body, l.fetched_at from public.gradbuddy_lists l where l.path = p_path;
end;
$$;

create function public.save_gradbuddy_list(p_key text, p_path text, p_etag text, p_body jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.server_key_ok(p_key) then
    raise exception 'server key required' using errcode = '42501';
  end if;
  insert into public.gradbuddy_lists as l (path, etag, body, fetched_at)
  values (p_path, p_etag, p_body, now())
  on conflict (path) do update set etag = excluded.etag, body = excluded.body, fetched_at = excluded.fetched_at;
end;
$$;

-- The "Stop these emails" link of a reminder opens on any device, so it can't use the student's session.
-- The server checks the link's signature first, then turns reminders off here.
create function public.stop_reminders(p_key text, p_profile uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.server_key_ok(p_key) then
    raise exception 'server key required' using errcode = '42501';
  end if;
  update public.profiles set email = null, email_opt_in = false where id = p_profile;
  delete from public.reminders where profile_id = p_profile and not sent;
end;
$$;

-- Delete my data: the caller's own profile, and with it their plan, reminders and GradBuddy answers. An
-- anonymous account goes too, with its sessions; an account with a login (an admin) stays.
create function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.profiles where id = v_me;
  delete from auth.users where id = v_me and is_anonymous;
end;
$$;

revoke all on function public.gradbuddy_list(text, text) from public;
revoke all on function public.save_gradbuddy_list(text, text, text, jsonb) from public;
revoke all on function public.stop_reminders(text, uuid) from public;
revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.gradbuddy_list(text, text) to anon, authenticated;
grant execute on function public.save_gradbuddy_list(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.stop_reminders(text, uuid) to anon, authenticated;
grant execute on function public.delete_my_data() to authenticated;
