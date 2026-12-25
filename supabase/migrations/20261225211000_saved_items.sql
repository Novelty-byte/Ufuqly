-- What a student saved: scholarships from their own plan, and competitions. It belongs to the account and not the profile,
-- so a visitor without a plan can save a competition. Only the item is kept, never its dates: those are read from the
-- records each time.
create table public.saved_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entity_type text not null check (entity_type in ('scholarship', 'competition')),
  entity_id uuid not null,
  saved_at timestamptz not null default now(),
  -- Kept after "Remove", so that Undo works for a scholarship that has left the plan.
  removed_at timestamptz,
  constraint saved_items_once unique (user_id, entity_type, entity_id)
);

alter table public.saved_items enable row level security;
grant select on public.saved_items to authenticated;
create policy "students read their own saved items" on public.saved_items
  for select to authenticated using ((select auth.uid()) = user_id);

-- The only way to write one. A scholarship can be saved from the student's own plan only, so nobody can open the others
-- by id. False when it can't be saved.
create function public.set_saved(p_type text, p_id uuid, p_on boolean)
returns boolean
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
  if not p_on then
    update public.saved_items set removed_at = now()
      where user_id = v_me and entity_type = p_type and entity_id = p_id and removed_at is null;
    return true;
  end if;
  update public.saved_items set saved_at = case when removed_at is null then saved_at else now() end, removed_at = null
    where user_id = v_me and entity_type = p_type and entity_id = p_id;
  if found then
    return true;
  end if;
  insert into public.saved_items (user_id, entity_type, entity_id)
    select v_me, p_type, p_id
    where case p_type
      when 'scholarship' then exists (
        select 1 from public.plans p
        where p.profile_id = v_me and p.items @> jsonb_build_array(jsonb_build_object('id', p_id)))
      when 'competition' then exists (
        select 1 from public.competitions c where c.id = p_id and c.verified and not c.is_sample)
      else false
    end
    on conflict on constraint saved_items_once do update set removed_at = null;
  return found;
end;
$$;

revoke all on function public.set_saved(text, uuid, boolean) from public, anon;
grant execute on function public.set_saved(text, uuid, boolean) to authenticated;

-- Saved items go with the rest, also for an account that stays.
create or replace function public.delete_my_data()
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
  delete from public.saved_items where user_id = v_me;
  delete from public.profiles where id = v_me;
  delete from auth.users where id = v_me and is_anonymous;
end;
$$;
