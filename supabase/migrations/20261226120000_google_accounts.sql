-- "Save to my Google account" and "Open my saved plan". Signing in with Google gives an account of its own, so what the
-- student made on this device, in an account without a login, moves into it.

-- The address of a plan has the account's id in it. An old one, in a reminder email or a bookmark, still finds the plan.
create table public.moved_plans (
  old_id uuid primary key,
  new_id uuid not null references auth.users (id) on delete cascade
);
create index moved_plans_new_id on public.moved_plans (new_id);

alter table public.moved_plans enable row level security;
grant select on public.moved_plans to authenticated;
create policy "students see what moved to them" on public.moved_plans
  for select to authenticated using ((select auth.uid()) = new_id);

-- Moves the account `p_from` into the caller's and deletes it. Our server calls this, after checking that this browser
-- holds both sessions. One plan is kept: the caller's own, or the one that comes in. Saved items of both stay, and
-- reminders stay on if either had them on.
create function public.join_accounts(p_key text, p_from uuid, p_keep_mine boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_hidden boolean;
  v_email text;
begin
  if not private.server_key_ok(p_key) or v_me is null or p_from = v_me then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select is_anonymous into v_hidden from auth.users where id = p_from for update;
  if not found then
    return; -- already moved, or deleted
  end if;
  if not v_hidden then
    raise exception 'that account has a login' using errcode = '42501';
  end if;

  insert into public.saved_items (user_id, entity_type, entity_id, saved_at, removed_at)
    select v_me, s.entity_type, s.entity_id, s.saved_at, s.removed_at from public.saved_items s where s.user_id = p_from
    on conflict on constraint saved_items_once do update
      set removed_at = case when saved_items.removed_at is null or excluded.removed_at is null then null else saved_items.removed_at end;

  -- the kept plan's address first
  select p.email into v_email from public.profiles p
    where p.id in (v_me, p_from) and p.email is not null
    order by (p.id = v_me) = p_keep_mine desc
    limit 1;

  if not p_keep_mine then
    delete from public.profiles where id = v_me; -- its plan and reminders go with it
    insert into public.profiles
      select (jsonb_populate_record(p, jsonb_build_object('id', v_me))).* from public.profiles p where p.id = p_from;
    update public.plans set profile_id = v_me where profile_id = p_from;
    update public.reminders set profile_id = v_me where profile_id = p_from;
    update public.gradbuddy_cache set profile_id = v_me where profile_id = p_from;
  end if;
  if v_email is not null then
    update public.profiles set email = v_email, email_opt_in = true where id = v_me;
  end if;

  insert into public.moved_plans (old_id, new_id) values (p_from, v_me);
  delete from auth.users where id = p_from; -- whatever is left of it goes too
end;
$$;

revoke all on function public.join_accounts(text, uuid, boolean) from public, anon;
grant execute on function public.join_accounts(text, uuid, boolean) to authenticated;

-- The stop link in an email sent before the plan moved still works.
create or replace function public.stop_reminders(p_key text, p_profile uuid)
returns void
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
  update public.profiles set email = null, email_opt_in = false where id = v_profile;
  delete from public.reminders where profile_id = v_profile and not sent;
end;
$$;
