-- An address is saved only by confirm_reminders, after a tap on the link sent to it. Until now a student's own session could
-- also write one straight into the profile, and the daily run would have written to a stranger. The functions that may
-- (confirm_reminders, join_accounts) run as their owner; a session of its own can still clear the address.
create function private.email_only_by_link()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and (tg_op = 'INSERT' or new.email is distinct from old.email) then
    raise exception 'the address is saved by the link sent to it' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.email_only_by_link() from public, anon, authenticated;

create trigger email_only_by_link before insert or update on public.profiles
  for each row when (new.email is not null) execute function private.email_only_by_link();
