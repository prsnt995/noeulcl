create table public.order_preferences (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 settings jsonb not null check(jsonb_typeof(settings)='object')
);
alter table public.order_preferences enable row level security;
revoke all on public.order_preferences from public, anon, authenticated;
grant select,insert,update on public.order_preferences to authenticated;
create policy private_preferences on public.order_preferences for all to authenticated
 using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
