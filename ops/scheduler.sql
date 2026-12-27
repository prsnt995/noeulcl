-- NoeulCL database setup, run as project owner. No service key or session storage.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create schema if not exists cl_tasks;
revoke all on schema cl_tasks from public,anon,authenticated;
grant usage on schema cl_tasks to anon,authenticated;
-- Treat the extension queue as public. It transports an unprivileged wake-up nonce only.
-- Pin the SHA-256 value from the verified production build before enabling any seller.
create table if not exists cl_tasks.verification(
 singleton boolean primary key default true check(singleton),
 verifier text not null check(verifier ~ '^[0-9a-f]{64}$')
);
alter table cl_tasks.verification enable row level security;
revoke all on cl_tasks.verification from public,anon,authenticated;

create table if not exists cl_tasks.enabled (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 since timestamptz not null default now()
);
create table if not exists cl_tasks.jobs (
 owner_id uuid not null references cl_tasks.enabled(owner_id) on delete cascade,
 channel int not null, connection text not null, fingerprint bytea not null,
 attempt timestamptz not null, completed timestamptz, success timestamptz,
 state text not null, changes int not null default 0, digest bytea unique, expires timestamptz,
 primary key(owner_id,channel)
);
alter table cl_tasks.enabled enable row level security;
alter table cl_tasks.jobs enable row level security;
revoke all on cl_tasks.enabled,cl_tasks.jobs from public,anon,authenticated;

-- Recheck plan and exact current store binding at every step, including commit.
create or replace view cl_tasks.active with (security_invoker=true) as
select p.owner_id, c.channel, c.provider, c.entry, c.entry->>'connectionId' as connection,
 sha256(convert_to((c.entry->>'token')||':'||c.provider::text,'UTF8')) as fingerprint,
 p.settings->>('id'||c.channel) as alias
from cl_tasks.enabled onoff
join public.order_preferences p on p.owner_id=onoff.owner_id
join auth.users u on u.id=p.owner_id
join noeulcl_private.entitlements e on e.id=p.owner_id
cross join lateral (
 select n as channel,n as provider,p.settings->'sellers'->(n::text) as entry
 from unnest(array[0,1,3,5]) n
 union all
 select (idx+5)::int,case w->>'provider' when '0' then 0 when '1' then 1 when '3' then 3 end,w
 from jsonb_array_elements(case when jsonb_typeof(p.settings->'websites')='array'
 then p.settings->'websites' else '[]'::jsonb end) with ordinality t(w,idx)
) c
where u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())
 and (e.admin or (not coalesce(e.blocked,false) and (e.started is null or e.free or e.until_at>now())))
 and c.provider is not null and c.entry->>'connectionId' <> '' and length(c.entry->>'token') between 12 and 4096
 and coalesce(c.entry->>'awaitingWing','false') <> 'true'
 and coalesce(p.settings->'sites'->>(c.channel::text),'true')='true';
revoke all on cl_tasks.active from public,anon,authenticated;

create or replace function cl_tasks.dispatch() returns void language plpgsql set search_path='' as $fn$
declare s record; ticket text;
begin
 if not exists(select 1 from cl_tasks.verification) then return; end if;
 if not pg_try_advisory_xact_lock(785122463) then return; end if;
 for s in select a.* from cl_tasks.active a left join cl_tasks.jobs j using(owner_id,channel)
  where j.attempt is null or a.fingerprint<>j.fingerprint or j.connection<>a.connection
   or j.attempt<=now()-interval '4 minutes 50 seconds'
  order by j.attempt nulls first,a.owner_id,a.channel limit 4
 loop
  ticket:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  insert into cl_tasks.jobs as j(owner_id,channel,connection,fingerprint,attempt,state,digest,expires)
  values(s.owner_id,s.channel,s.connection,s.fingerprint,now(),'queued',sha256(convert_to(ticket,'UTF8')),now()+interval '90 seconds')
  on conflict (owner_id,channel) do update set connection=excluded.connection,fingerprint=excluded.fingerprint,
   attempt=excluded.attempt, state='queued',digest=excluded.digest,expires=excluded.expires,changes=0,
   success=case when j.fingerprint=excluded.fingerprint and j.connection=excluded.connection then j.success end;
  perform net.http_post(url:='https://www.noeulcl.com/api/background',
   body:=jsonb_build_object('ticket',ticket),timeout_milliseconds:=62000);
 end loop;
end $fn$;
revoke all on function cl_tasks.dispatch() from public,anon,authenticated;

create or replace function cl_tasks.process(stage text,code text,packet jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $fn$
declare j cl_tasks.jobs%rowtype; s record; p jsonb; n int:=0; result jsonb;
begin
 if code is null or code !~ '^[0-9a-f]{64}$' then return null; end if;
 if not exists(select 1 from cl_tasks.verification v where length(packet->>'credential')=64 and
    v.verifier=encode(sha256(convert_to(packet->>'credential','UTF8')),'hex')) then return null; end if;
 select * into j from cl_tasks.jobs t where t.digest=sha256(convert_to(code,'UTF8')) and t.expires>clock_timestamp() for update;
 if not found then return null; end if;
 select * into s from cl_tasks.active a where a.owner_id=j.owner_id and a.channel=j.channel
  and a.fingerprint=j.fingerprint and a.connection=j.connection;
 if not found then return null; end if;
 if stage='take' and j.state='queued' and packet->>'proof' ~ '^[0-9a-f]{64}$' then
  update cl_tasks.jobs set digest=sha256(convert_to(packet->>'proof','UTF8')),state='running',expires=now()+interval '75 seconds'
    where owner_id=j.owner_id and channel=j.channel;
  return jsonb_build_object('owner',s.owner_id,'channel',s.channel,'provider',s.provider,'alias',s.alias,
    'entry',jsonb_build_object('token',s.entry->>'token','host',s.entry->>'host','connectionId',s.connection),
    'recent',coalesce(j.success>now()-interval '20 hours',false));
 end if;
 if j.state<>'running' then return null; end if;
 if stage='previous' and jsonb_array_length(packet->'numbers')<=80 then
  select coalesce(jsonb_agg(o.payload),'[]'::jsonb) into result from public.orders o
   where o.owner_id=j.owner_id and o.payload->>'mode'='1' and o.payload->>'channel'=j.channel::text
   and o.payload->>'num' in (select jsonb_array_elements_text(packet->'numbers'));
  return result;
 elsif stage='save' and jsonb_array_length(packet->'orders')<=80 then
  for p in select jsonb_array_elements(packet->'orders') loop
   if (p->>'channel'=j.channel::text and p->>'mode'='1' and p->>'imported'='true'
    and p->>'claimConnection'=j.connection and length(p->>'num')>0 and (p->>'version')::int>=1) is not true
    then raise exception 'invalid import'; end if;
   if p->>'version'='1' then
    insert into public.orders(id,owner_id,version,payload) values((p->>'id')::uuid,j.owner_id,1,p) on conflict do nothing;
   else
    update public.orders o set payload=p,version=o.version+1
     where o.owner_id=j.owner_id and o.id=(p->>'id')::uuid and o.version=(p->>'version')::int-1
      and o.payload->>'num'=p->>'num' and o.payload->>'mode'='1' and o.payload->>'channel'=j.channel::text
      and o.payload->>'imported'='true' and coalesce(o.payload->>'claimConnection',j.connection)=j.connection;
   end if;
   if found then n:=n+1; end if;
  end loop;
  return to_jsonb(n);
 elsif stage='finish' and packet->>'state' in ('ok','partial','read','save') then
  update cl_tasks.jobs set digest=null,expires=null,state=packet->>'state',completed=now(),
   success=case when packet->>'state' in ('ok','partial') then now() else success end,
   changes=coalesce((packet->>'changes')::int,0) where owner_id=j.owner_id and channel=j.channel;
  return 'true'::jsonb;
 end if;
 return null;
end $fn$;
revoke all on function cl_tasks.process(text,text,jsonb) from public,anon,authenticated;
grant execute on function cl_tasks.process(text,text,jsonb) to anon;
create or replace function public.cl_worker(stage text,code text,packet jsonb) returns jsonb
 language sql security invoker set search_path='' as 'select cl_tasks.process($1,$2,$3)';
revoke all on function public.cl_worker(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_worker(text,text,jsonb) to anon;

create or replace function cl_tasks.control(requested boolean) returns jsonb
 language plpgsql security definer set search_path='' as $fn$
declare uid uuid:=auth.uid(); shops jsonb;
begin
 if uid is null then raise exception 'login'; end if;
 if requested is false then
  delete from cl_tasks.enabled where owner_id=uid;
 elsif requested is true then
  if not exists(select 1 from cl_tasks.verification) then raise exception 'unavailable'; end if;
  if not public.cl_can_use() then raise exception 'subscription'; end if;
  insert into cl_tasks.enabled(owner_id) values(uid) on conflict do nothing;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('channel',a.channel,'connection',a.connection,'success',j.success,
  'changes',j.changes,'attempt',j.attempt,'state',case when j.expires<now() then 'timeout' else coalesce(j.state,'waiting') end)
  order by a.channel),'[]'::jsonb) into shops
 from cl_tasks.active a left join cl_tasks.jobs j using(owner_id,channel,connection,fingerprint)
 where a.owner_id=uid;
 return jsonb_build_object('enabled',exists(select 1 from cl_tasks.enabled where owner_id=uid),'shops',shops);
end $fn$;
revoke all on function cl_tasks.control(boolean) from public,anon,authenticated;
grant execute on function cl_tasks.control(boolean) to authenticated;
create or replace function public.cl_schedule(requested boolean default null) returns jsonb
 language sql security invoker set search_path='' as 'select cl_tasks.control($1)';
revoke all on function public.cl_schedule(boolean) from public,anon,authenticated;
grant execute on function public.cl_schedule(boolean) to authenticated;

select cron.schedule('noeulcl-order-poll','* * * * *','select cl_tasks.dispatch()');
notify pgrst,'reload schema';
commit;
