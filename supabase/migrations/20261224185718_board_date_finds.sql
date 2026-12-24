-- Result dates the weekly search found on the boards' sites and in the news. An admin approves or rejects each one on the
-- Board dates tab; only then does the Result Clock use it. RLS is on and no browser role has a grant.
create table public.board_date_finds (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  boards text[] not null check (cardinality(boards) > 0),
  exam text not null check (exam in ('hssc_part1', 'hssc_part2')),
  year smallint not null,
  result_date date not null,
  quote text not null,
  source_url text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewer text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  -- A date an admin has rejected isn't offered again.
  constraint board_date_finds_once unique (boards, exam, year, result_date)
);
alter table public.board_date_finds enable row level security;
revoke all on public.board_date_finds from anon, authenticated;
grant select, insert, update, delete on public.board_date_finds to service_role;

-- Approving writes the date to every board of the find, with its log entries, together or not at all. Only the service
-- role may call it, and the server does so only after its own admin check.
create function public.review_board_date(p_admin text, p_id uuid, p_approve boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  f public.board_date_finds;
begin
  if coalesce(p_admin, '') = '' then
    raise exception 'admin required' using errcode = '42501';
  end if;
  select * into f from public.board_date_finds where id = p_id and status = 'pending' for update;
  if not found then
    raise exception 'already reviewed' using errcode = 'P0002';
  end if;

  if p_approve then
    with saved as (
      insert into public.board_result_history as h (board, region, exam, year, student_group, status, result_date, result_source_url)
      select b, (select o.region from public.board_result_history o where o.board = b limit 1), f.exam, f.year, 'all',
        case when f.result_date <= (now() at time zone 'Asia/Karachi')::date then 'result_out' else 'date_announced' end, f.result_date, f.source_url
      from unnest(f.boards) as b
      on conflict (board, exam, year, student_group)
        do update set status = excluded.status, result_date = excluded.result_date, result_source_url = excluded.result_source_url
      returning h.id
    )
    insert into public.admin_log (admin, action, table_name, row_id, changes)
    select p_admin, 'approve', 'board_result_history', s.id::text, jsonb_build_object('result_date', f.result_date, 'result_source_url', f.source_url, '_find', f.id) from saved s;
  else
    insert into public.admin_log (admin, action, table_name, row_id) values (p_admin, 'reject', 'board_date_finds', f.id::text);
  end if;
  update public.board_date_finds set status = case when p_approve then 'approved' else 'rejected' end, reviewer = p_admin, reviewed_at = now() where id = f.id;
end;
$$;
revoke all on function public.review_board_date(text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.review_board_date(text, uuid, boolean) to service_role;
