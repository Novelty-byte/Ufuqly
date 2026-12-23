-- Phase 7: the admin pages, the daily recheck job and the weekly pipeline (UFUQLY_BUILD_NOTES.md sections 1 and 6).

-- ---------- Recheck ----------

-- Scholarships have had this since the first migration; competitions' dates pass too.
alter table public.competitions add column needs_recheck boolean not null default false;

-- A passed deadline stays visible (it moves to Next cycle) and is flagged for an admin. Records whose
-- universities set their own deadline have none, so they are never touched.
create function private.flag_passed_deadlines()
returns void
language sql
set search_path = ''
as $$
  update public.scholarships set needs_recheck = true
  where deadline is not null and deadline < (now() at time zone 'Asia/Karachi')::date and not needs_recheck;
  update public.competitions set needs_recheck = true
  where deadline < (now() at time zone 'Asia/Karachi')::date and not needs_recheck;
$$;
revoke all on function private.flag_passed_deadlines() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
-- 19:10 UTC is 00:10 in Pakistan.
select cron.schedule('flag-passed-deadlines', '10 19 * * *', 'select private.flag_passed_deadlines()');
select private.flag_passed_deadlines();

-- ---------- The pipeline's page list ----------

-- The list is private (the repo is public), so it lives here instead of in a sources.yml. It is loaded from
-- the team's spreadsheet by scripts/pipeline/load-sources.mts. RLS is on and no browser role has a grant.
alter table public.source_pages
  add column name text,
  add column kind text not null default 'scholarship' check (kind in ('scholarship', 'competition', 'board')),
  add column country text,
  add column official boolean not null default true,
  add column active boolean not null default true;

-- ---------- Admin ----------

-- Who did what, and when. Only the server reads or writes it.
create table public.admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin text not null,
  action text not null check (action in ('add', 'edit', 'approve', 'edit_approve', 'reject', 'skip', 'recheck', 'spot_match', 'spot_mismatch')),
  table_name text not null,
  row_id text not null,
  changes jsonb not null default '{}'::jsonb
);
create index admin_log_newest on public.admin_log (at desc);
alter table public.admin_log enable row level security;
revoke all on public.admin_log from anon, authenticated;
grant select, insert on public.admin_log to service_role;

-- Every admin write goes through here, so a change and its log entry are saved together or not at all.
-- p_id null adds a row. p_queue is the review_queue item being approved. Only the service role may call it,
-- and the server does so only after its own admin check.
create function public.admin_write(
  p_admin text, p_action text, p_table text, p_id text, p_values jsonb, p_queue uuid default null, p_note text default null
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id text := p_id;
  v_cols text;
  v_rows integer;
  v_item uuid := case when p_table = 'review_queue' then p_id::uuid else p_queue end;
begin
  if coalesce(p_admin, '') = '' then
    raise exception 'admin required' using errcode = '42501';
  end if;
  if p_table not in ('scholarships', 'competitions', 'board_result_history', 'review_queue') then
    raise exception 'table not allowed' using errcode = '42501';
  end if;
  if v_item is not null then
    perform 1 from public.review_queue q where q.id = v_item and q.status in ('pending', 'skipped') for update;
    if not found then
      raise exception 'already reviewed' using errcode = 'P0002';
    end if;
  end if;

  select string_agg(quote_ident(k), ', ') into v_cols from jsonb_object_keys(p_values) as k;
  if v_cols is not null and p_id is null then
    execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1) returning id::text', p_table, v_cols, v_cols, p_table)
      into v_id using p_values;
  elsif v_cols is not null then
    execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where t.id::text = $2', p_table, v_cols, v_cols, p_table)
      using p_values, p_id;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then
      raise exception 'no such row' using errcode = 'P0002';
    end if;
  end if;

  if p_queue is not null then
    update public.review_queue
      set status = 'approved', reviewer = p_admin, reviewed_at = now(), live_record_id = v_id::uuid
      where id = p_queue;
  end if;

  insert into public.admin_log (admin, action, table_name, row_id, changes)
  values (p_admin, p_action, p_table, v_id, p_values || jsonb_strip_nulls(jsonb_build_object('_note', p_note, '_queue', p_queue)));
  return v_id;
end;
$$;
revoke all on function public.admin_write(text, text, text, text, jsonb, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_write(text, text, text, text, jsonb, uuid, text) to service_role;
