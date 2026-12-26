-- "Needs recheck" now ends when somebody checks the record. Before, a closed scholarship that had just been
-- saved was marked again: by the save itself, and by this nightly job. A mark comes back when a deadline passes
-- after the last check, and 30 days after the last check while the round is still closed, so that nobody forgets
-- to look for the next date.
create or replace function private.flag_passed_deadlines()
returns void
language sql
set search_path = ''
as $$
  with day as (select (now() at time zone 'Asia/Karachi')::date as today)
  update public.scholarships set needs_recheck = true from day
  where deadline < today and not needs_recheck and (last_checked <= deadline or last_checked < today - 30);
  with day as (select (now() at time zone 'Asia/Karachi')::date as today)
  update public.competitions set needs_recheck = true from day
  where deadline < today and not needs_recheck and (last_checked <= deadline or last_checked < today - 30);
$$;

-- The marks that are on now, by the same rule. One that an admin set by hand stays until the record is saved.
update public.scholarships set needs_recheck = false
where needs_recheck and id::text not in (select row_id from public.admin_log where action in ('recheck', 'spot_mismatch'));
update public.competitions set needs_recheck = false
where needs_recheck and id::text not in (select row_id from public.admin_log where action in ('recheck', 'spot_mismatch'));
select private.flag_passed_deadlines();
