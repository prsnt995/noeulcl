create table public.orders(
 id uuid primary key,
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 version integer not null default 1,
 payload jsonb not null check(jsonb_typeof(payload)='object' and payload ? 'id' and payload->>'id'=id::text)
);
create unique index orders_channel_number on public.orders(owner_id,(payload->>'mode'),(payload->>'channel'),(payload->>'num'));
alter table public.orders enable row level security;
revoke all on public.orders from public,anon,authenticated;
grant select, insert, update on public.orders to authenticated;
create policy own_orders on public.orders for all to authenticated
using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
