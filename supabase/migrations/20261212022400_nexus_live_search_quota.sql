create table if not exists public.nexus_search_monthly (
  period date primary key, calls integer not null check (calls between 0 and 600)
);
create table if not exists public.nexus_search_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_day date not null, calls integer not null check (calls between 0 and 5),
  primary key (user_id, usage_day)
);
alter table public.nexus_search_monthly enable row level security;
alter table public.nexus_search_daily enable row level security;
revoke all on table public.nexus_search_monthly, public.nexus_search_daily from public, anon, authenticated;
grant select, insert, update on table public.nexus_search_monthly, public.nexus_search_daily to service_role;
create or replace function public.nexus_reserve_search(p_user uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  d date := (now() at time zone 'America/Sao_Paulo')::date;
  m date := date_trunc('month', d)::date;
  g integer;
  u integer;
begin
  if p_user is null then return false; end if;
  insert into public.nexus_search_monthly (period,calls) values(m,0) on conflict do nothing;
  select calls into g from public.nexus_search_monthly where period=m for update;
  if g>=600 then return false; end if;
  insert into public.nexus_search_daily(user_id,usage_day,calls) values(p_user,d,0) on conflict do nothing;
  select calls into u from public.nexus_search_daily where user_id=p_user and usage_day=d for update;
  if u>=5 then return false; end if;
  update public.nexus_search_monthly set calls=calls+1 where period=m;
  update public.nexus_search_daily set calls=calls+1 where user_id=p_user and usage_day=d;
  return true;
end;
$$;
revoke execute on function public.nexus_reserve_search(uuid) from public, anon, authenticated;
grant execute on function public.nexus_reserve_search(uuid) to service_role;
