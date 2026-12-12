create table if not exists public.nexus_account_roles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check (role in ('client','team')),
 updated_at timestamptz not null default now()
);
alter table public.nexus_account_roles enable row level security;
revoke all on table public.nexus_account_roles from public, anon, authenticated;
grant select, insert, update on table public.nexus_account_roles to service_role;
create or replace function public.nexus_assign_account_role(p_email text, p_role text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare match_count integer; target_user uuid;
begin
 if p_role is null or p_role not in ('client','team') or p_email is null or length(p_email)>254 then return false; end if;
 select count(*), (array_agg(id))[1] into match_count,target_user
 from auth.users
 where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null
 and coalesce(is_anonymous,false)=false and coalesce(raw_app_meta_data->>'nexus_admin','false')<>'true';
 if match_count<>1 or target_user is null then return false; end if;
 insert into public.nexus_account_roles(user_id,role) values(target_user,p_role)
 on conflict(user_id) do update set role=excluded.role, updated_at=now();
 return true;
end;
$$;
revoke all on function public.nexus_assign_account_role(text,text) from public, anon, authenticated;
grant execute on function public.nexus_assign_account_role(text,text) to service_role;
