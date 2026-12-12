create table if not exists public.nexus_assistant_preferences (
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 bot_name text not null default 'Guri' check (bot_name=btrim(bot_name) and char_length(bot_name) between 1 and 30 and bot_name !~ '[[:cntrl:]]')
);
alter table public.nexus_assistant_preferences enable row level security;
revoke all on table public.nexus_assistant_preferences from public, anon, authenticated;
grant select,insert,update on table public.nexus_assistant_preferences to authenticated;
create policy nexus_assistant_owner_read on public.nexus_assistant_preferences for select to authenticated using ((select auth.uid())=user_id);
create policy nexus_assistant_owner_insert on public.nexus_assistant_preferences for insert to authenticated with check ((select auth.uid())=user_id);
create policy nexus_assistant_owner_update on public.nexus_assistant_preferences for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
