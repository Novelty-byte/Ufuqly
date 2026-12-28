-- How often one internet connection used the chat and the scam check in the last hour. Both cost money at Gemini and
-- Tavily, and need no login. The limits are in src/lib/limit.ts. The server sends a scrambled address, never the address
-- itself, and the counts are deleted within two hours.
create table private.request_counts (
  hour timestamptz not null,
  what text not null check (what in ('chat', 'check')),
  who text not null check (length(who) = 43),
  count integer not null default 1,
  primary key (hour, what, who)
);
alter table private.request_counts enable row level security;
revoke all on table private.request_counts from public, anon, authenticated;

-- Adds one and returns this hour's total.
create function public.count_request(p_key text, p_what text, p_who text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not private.server_key_ok(p_key) then
    raise exception 'server key required' using errcode = '42501';
  end if;
  insert into private.request_counts as c (hour, what, who) values (date_trunc('hour', now()), p_what, p_who)
    on conflict (hour, what, who) do update set count = c.count + 1
    returning c.count into v_count;
  return v_count;
end;
$$;
revoke all on function public.count_request(text, text, text) from public, anon, authenticated;
grant execute on function public.count_request(text, text, text) to anon, authenticated;

select cron.schedule('forget-request-counts', '5 * * * *', $$delete from private.request_counts where hour < date_trunc('hour', now())$$);
