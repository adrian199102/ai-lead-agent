-- Draft only. No hosted deployment, policy seed, paid entitlement or runtime cutover.
begin;
create table private.billing_trial_usage_policies (
 business_id uuid primary key references private.billing_trial_entitlements(business_id) on delete cascade,
 enabled boolean not null default false,
 token_limit bigint not null check(token_limit>0),
 model_call_limit bigint not null check(model_call_limit>0),
 reserved_tokens bigint not null default 0 check(reserved_tokens>=0),
 reserved_calls bigint not null default 0 check(reserved_calls>=0)
);
create table private.billing_trial_usage_reservations (
 business_id uuid not null references private.billing_trial_entitlements(business_id) on delete cascade,
 source text not null check(source in ('ice','qualify','inbound')),
 work_key text not null check(length(work_key) between 1 and 200),
 reserved_tokens integer not null check(reserved_tokens between 1 and 7000),
 reserved_at timestamptz not null default clock_timestamp(),
 primary key(business_id,source,work_key)
);
alter table private.billing_trial_usage_policies enable row level security;
alter table private.billing_trial_usage_reservations enable row level security;
revoke all on private.billing_trial_usage_policies,private.billing_trial_usage_reservations from public,anon,authenticated,service_role;

-- Only callable by trusted database wrappers. Same trial lock serializes every
-- source; no time window reset or refund on ambiguous provider failure.
-- Token reservations are conservative estimates, not a verified monetary cap.
create function private.reserve_trial_model_budget(p_business_id uuid,p_source text,p_work_key text,p_tokens integer)
returns text language plpgsql security invoker set search_path='' as $$
declare t private.billing_trial_entitlements%rowtype; p private.billing_trial_usage_policies%rowtype;
 v_now timestamptz;
begin
 if p_business_id is null or p_source is null or p_source not in ('ice','qualify','inbound')
 or p_work_key is null or length(p_work_key) not between 1 and 200 or p_tokens is null or p_tokens not between 1 and 7000 then return 'invalid'; end if;
 select * into t from private.billing_trial_entitlements where business_id=p_business_id for update;
 if not found then return 'no_trial'; end if;
 select * into p from private.billing_trial_usage_policies where business_id=p_business_id for update;
 if not found or not p.enabled then return 'no_policy'; end if;
 v_now:=clock_timestamp();
 if v_now<t.trial_starts_at or v_now>=t.trial_ends_at then return 'expired'; end if;
 if not exists(select 1 from private.billing_trial_claims c where c.business_id=p_business_id and c.claimed_at=t.trial_starts_at) then return 'no_trial'; end if;
 if exists(select 1 from private.billing_trial_usage_reservations where business_id=p_business_id and source=p_source and work_key=p_work_key) then return 'duplicate'; end if;
 if p.reserved_tokens>p.token_limit-p_tokens or p.reserved_calls>=p.model_call_limit then return 'limit'; end if;
 -- Updating the locked policy row also forces a serialization failure rather
 -- than stale counter reuse at higher isolation levels. Both writes are atomic.
 update private.billing_trial_usage_policies set reserved_tokens=reserved_tokens+p_tokens,reserved_calls=reserved_calls+1 where business_id=p_business_id;
 insert into private.billing_trial_usage_reservations(business_id,source,work_key,reserved_tokens) values(p_business_id,p_source,p_work_key,p_tokens);
 return 'reserved';
end $$;
revoke all on function private.reserve_trial_model_budget(uuid,text,text,integer) from public,anon,authenticated,service_role;

-- Candidate replacements, not overrides. Existing ICE authorization and
-- session limits run first; a denied budget rolls back that reservation in
-- the same SQL transaction. The stable turn ID (not ephemeral lease) is charged.
create function public.reserve_trial_ice_model_attempt(p_lease_id uuid,p_tokens integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare decision jsonb; t public.conversation_turns%rowtype;
begin
 decision:=public.reserve_ice_model_attempt(p_lease_id,p_tokens);
 if decision->>'allow' is distinct from 'true' then return decision; end if;
 select * into strict t from public.conversation_turns where lease_id=p_lease_id and ice_attempt_lease=p_lease_id and status='processing' for update;
 if private.reserve_trial_model_budget(t.business_id,'ice',t.id::text,p_tokens) is distinct from 'reserved' then
  raise exception 'Trial model budget unavailable' using errcode='P0001';
 end if;
 return decision;
end $$;
-- Reuse existing active session, role, payload and one-shot extraction checks.
-- Neither wrapper admits paid or sandbox subscription coverage.
create function public.reserve_trial_api_extraction(p_business_id uuid,p_user_id uuid,p_session_id uuid,p_operation text,p_event_key text,p_payload_hash text,p_lead_id uuid,p_tokens integer)
returns text language plpgsql security definer set search_path='' as $$
declare decision text;
begin
 decision:=public.reserve_api_extraction(p_business_id,p_user_id,p_session_id,p_operation,p_event_key,p_payload_hash,p_lead_id);
 if decision is distinct from 'reserved' then return decision; end if;
 if private.reserve_trial_model_budget(p_business_id,p_operation,p_event_key,p_tokens) is distinct from 'reserved' then
  raise exception 'Trial model budget unavailable' using errcode='P0001';
 end if;
 return decision;
end $$;
revoke all on function public.reserve_trial_ice_model_attempt(uuid,integer),public.reserve_trial_api_extraction(uuid,uuid,uuid,text,text,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.reserve_trial_ice_model_attempt(uuid,integer),public.reserve_trial_api_extraction(uuid,uuid,uuid,text,text,text,uuid,integer) to service_role;
commit;
