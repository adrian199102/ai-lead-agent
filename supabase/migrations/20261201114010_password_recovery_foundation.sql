-- Draft: service-only authorization for administrative recovery email requests.
create table public.password_reset_requests (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 requester_id uuid not null,
 target_id uuid not null,
 created_at timestamptz not null default now(),
 outcome text not null default 'pending' check(outcome in ('pending','accepted','failed'))
);
alter table public.password_reset_requests enable row level security;
revoke all on public.password_reset_requests from public,anon,authenticated;
grant select,insert,update on public.password_reset_requests to service_role;
create index password_reset_target_time on public.password_reset_requests(target_id,created_at desc);
create index password_reset_requester_time on public.password_reset_requests(requester_id,created_at desc);
create function public.authorize_workspace_password_reset(p_business_id uuid,p_requester_id uuid,p_target_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a text; t text; rid uuid;
begin
 if p_requester_id is null or p_target_id is null or p_requester_id=p_target_id then raise exception 'Forbidden' using errcode='42501'; end if;
 -- Serialize requests globally, including across workspaces.
 perform pg_advisory_xact_lock(hashtextextended('password-reset-requester:'||p_requester_id::text,0));
 perform pg_advisory_xact_lock(hashtextextended('password-reset-target:'||p_target_id::text,0));
 select role into a from public.business_memberships where business_id=p_business_id and user_id=p_requester_id for share;
 select role into t from public.business_memberships where business_id=p_business_id and user_id=p_target_id for share;
 if a is null or t is null or not ((a='owner' and t in ('admin','agent','viewer')) or (a='admin' and t in ('agent','viewer'))) then raise exception 'Forbidden' using errcode='42501'; end if;
 if exists(select 1 from public.password_reset_requests where target_id=p_target_id and created_at>now()-interval '5 minutes') or (select count(*) from public.password_reset_requests where requester_id=p_requester_id and created_at>now()-interval '1 hour')>=10 then raise exception 'Recovery request limit reached' using errcode='P0001'; end if;
 insert into public.password_reset_requests(business_id,requester_id,target_id) values(p_business_id,p_requester_id,p_target_id) returning id into rid;
 return jsonb_build_object('requestId',rid,'targetId',p_target_id);
end $$;
revoke all on function public.authorize_workspace_password_reset(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.authorize_workspace_password_reset(uuid,uuid,uuid) to service_role;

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
