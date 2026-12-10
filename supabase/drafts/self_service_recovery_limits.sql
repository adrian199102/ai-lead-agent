-- Draft: bounded self-service recovery admission; server-only keyed hashes.
create table public.self_service_recovery_limits (
 scope text not null check(scope in ('global','email','ip')),
 key_hash text not null check(key_hash ~ '^[0-9a-f]{64}$'),
 window_start timestamptz not null,
 attempts integer not null check(attempts between 1 and 100),
 primary key(scope,key_hash)
);
alter table public.self_service_recovery_limits enable row level security;
revoke all on public.self_service_recovery_limits from public,anon,authenticated;
grant select,insert,update,delete on public.self_service_recovery_limits to service_role;
create function public.admit_self_service_recovery(p_email_hash text,p_ip_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare t timestamptz; r record; global_key text:=repeat('0',64);
begin
 if p_email_hash is null or p_ip_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' or p_ip_hash !~ '^[0-9a-f]{64}$' then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('self-service-recovery-global',0));
 t:=clock_timestamp();
 delete from public.self_service_recovery_limits where window_start<t-interval '1 hour';
 for r in select * from (values ('global',global_key,100,interval '1 hour'),('email',p_email_hash,1,interval '5 minutes'),('ip',p_ip_hash,5,interval '15 minutes')) as q(scope,k,lim,duration) loop
  if exists(select 1 from public.self_service_recovery_limits l where l.scope=r.scope and l.key_hash=r.k and l.window_start>t-r.duration and l.attempts>=r.lim) then return false; end if;
 end loop;
 for r in select * from (values ('global',global_key,interval '1 hour'),('email',p_email_hash,interval '5 minutes'),('ip',p_ip_hash,interval '15 minutes')) as q(scope,k,duration) loop
  insert into public.self_service_recovery_limits as l(scope,key_hash,window_start,attempts) values(r.scope,r.k,t,1)
  on conflict(scope,key_hash) do update set window_start=case when l.window_start<=t-r.duration then t else l.window_start end,attempts=case when l.window_start<=t-r.duration then 1 else l.attempts+1 end;
 end loop;
 return true;
end $$;
revoke all on function public.admit_self_service_recovery(text,text) from public,anon,authenticated;
grant execute on function public.admit_self_service_recovery(text,text) to service_role;
