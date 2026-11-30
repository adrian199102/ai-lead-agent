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
declare a text; t text; e text; rid uuid;
begin
 if p_requester_id is null or p_target_id is null or p_requester_id=p_target_id then raise exception 'Forbidden' using errcode='42501'; end if;
 -- Serialize requests globally, including across workspaces.
 perform pg_advisory_xact_lock(hashtextextended('password-reset-requester:'||p_requester_id::text,0));
 perform pg_advisory_xact_lock(hashtextextended('password-reset-target:'||p_target_id::text,0));
 select role into a from public.business_memberships where business_id=p_business_id and user_id=p_requester_id for share;
 select role into t from public.business_memberships where business_id=p_business_id and user_id=p_target_id for share;
 if a is null or t is null or not ((a='owner' and t in ('admin','agent','viewer')) or (a='admin' and t in ('agent','viewer'))) then raise exception 'Forbidden' using errcode='42501'; end if;
 if exists(select 1 from public.password_reset_requests where target_id=p_target_id and created_at>now()-interval '5 minutes') or (select count(*) from public.password_reset_requests where requester_id=p_requester_id and created_at>now()-interval '1 hour')>=10 then raise exception 'Recovery request limit reached' using errcode='P0001'; end if;
 select email into e from auth.users where id=p_target_id and email_confirmed_at is not null;
 if e is null then raise exception 'Recovery unavailable' using errcode='42501'; end if;
 insert into public.password_reset_requests(business_id,requester_id,target_id) values(p_business_id,p_requester_id,p_target_id) returning id into rid;
 return jsonb_build_object('requestId',rid,'email',e);
end $$;
revoke all on function public.authorize_workspace_password_reset(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.authorize_workspace_password_reset(uuid,uuid,uuid) to service_role;
