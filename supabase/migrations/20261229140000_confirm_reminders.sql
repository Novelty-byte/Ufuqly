-- Reminders start only after a tap on the link we send to the address, so a typing mistake never writes to a stranger.
-- The address is in the signed link (src/lib/reminders/run.ts) and is saved here once it is proven. The link may be opened
-- on another device, without the student's session. Returns the plan it was for, or null: the plan is gone, or has another address.
create function public.confirm_reminders(p_key text, p_profile uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid := coalesce((select m.new_id from public.moved_plans m where m.old_id = p_profile), p_profile);
begin
  if not private.server_key_ok(p_key) then
    raise exception 'server key required' using errcode = '42501';
  end if;
  update public.profiles set email = p_email, email_opt_in = true
    where id = v_profile and (email is null or email = p_email)
    returning id into v_profile;
  return v_profile; -- null when no row matched
end;
$$;
revoke all on function public.confirm_reminders(text, uuid, text) from public, anon, authenticated;
grant execute on function public.confirm_reminders(text, uuid, text) to anon, authenticated;

-- These emails are counted too, so nobody can flood a stranger with them (src/lib/limit.ts).
alter table private.request_counts drop constraint request_counts_what_check;
alter table private.request_counts add constraint request_counts_what_check check (what in ('chat', 'check', 'mail'));
