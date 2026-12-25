-- "Delete my data" also removes an account that has been saved to Google. Before this it removed only accounts
-- without a login. An admin's account stays: only the service role can set `role`, so nobody can fake it.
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
  delete from auth.users where id = v_me and coalesce(raw_app_meta_data ->> 'role', '') <> 'admin';
end;
$$;
