-- Draft only; no hosted application, policy seed or runtime activation.
begin;
alter table private.billing_trial_usage_policies add column usage_hold boolean not null default false;
create table private.billing_trial_usage_receipts (
 business_id uuid not null, source text not null, work_key text not null,
 actual_tokens bigint check(actual_tokens between 0 and 4294967294),
 disposition text not null check(disposition in ('within_reservation','overrun','unknown')),
 received_at timestamptz not null default clock_timestamp(),
 primary key(business_id,source,work_key),
 foreign key(business_id,source,work_key) references private.billing_trial_usage_reservations(business_id,source,work_key) on delete cascade,
 check((actual_tokens is null)=(disposition='unknown'))
);
alter table private.billing_trial_usage_receipts enable row level security;
revoke all on private.billing_trial_usage_receipts from public,anon,authenticated,service_role;

-- The same workspace locks serialize admission and receipt finalization.
-- No refunds or automatic hold release. Actuals are provider-reported tokens,
-- not verified dollar charges. A lost receipt leaves the reservation pending.
create function private.record_trial_usage_receipt(p_business_id uuid,p_source text,p_work_key text,p_actual_tokens bigint)
returns text language plpgsql security invoker set search_path='' as $$
declare r private.billing_trial_usage_reservations%rowtype; s private.billing_trial_usage_receipts%rowtype; d text;
begin
 if p_actual_tokens is not null and (p_actual_tokens<0 or p_actual_tokens>4294967294) then raise exception 'Invalid usage' using errcode='22023'; end if;
 perform 1 from private.billing_trial_entitlements where business_id=p_business_id for update;
 if not found then return 'unlinked'; end if;
 perform 1 from private.billing_trial_usage_policies where business_id=p_business_id for update;
 if not found then return 'unlinked'; end if;
 select * into r from private.billing_trial_usage_reservations where business_id=p_business_id and source=p_source and work_key=p_work_key;
 if not found then return 'unlinked'; end if;
 select * into s from private.billing_trial_usage_receipts where business_id=p_business_id and source=p_source and work_key=p_work_key;
 if found then
  if s.actual_tokens is not distinct from p_actual_tokens then return 'duplicate'; end if;
  update private.billing_trial_usage_policies set usage_hold=true where business_id=p_business_id;
  return 'conflict';
 end if;
 d:=case when p_actual_tokens is null then 'unknown' when p_actual_tokens>r.reserved_tokens then 'overrun' else 'within_reservation' end;
 insert into private.billing_trial_usage_receipts(business_id,source,work_key,actual_tokens,disposition) values(p_business_id,p_source,p_work_key,p_actual_tokens,d);
 if d<>'within_reservation' then update private.billing_trial_usage_policies set usage_hold=true where business_id=p_business_id; end if;
 return d;
end $$;
revoke all on function private.record_trial_usage_receipt(uuid,text,text,bigint) from public,anon,authenticated,service_role;

create or replace function private.reserve_trial_model_budget(p_business_id uuid,p_source text,p_work_key text,p_tokens integer)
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
 if p.usage_hold then return 'usage_review_required'; end if;
 v_now:=clock_timestamp();
 if v_now<t.trial_starts_at or v_now>=t.trial_ends_at then return 'expired'; end if;
 if not exists(select 1 from private.billing_trial_claims c where c.business_id=p_business_id and c.claimed_at=t.trial_starts_at) then return 'no_trial'; end if;
 if exists(select 1 from private.billing_trial_usage_reservations where business_id=p_business_id and source=p_source and work_key=p_work_key) then return 'duplicate'; end if;
 -- One unsettled provider attempt per trial tenant, across all sources.
 if exists(select 1 from private.billing_trial_usage_reservations r
   where r.business_id=p_business_id and not exists(select 1 from private.billing_trial_usage_receipts s
   where s.business_id=r.business_id and s.source=r.source and s.work_key=r.work_key)) then return 'usage_review_required'; end if;
 if p.reserved_tokens>p.token_limit-p_tokens or p.reserved_calls>=p.model_call_limit then return 'limit'; end if;
 -- Updating the locked policy row also forces a serialization failure rather
 -- than stale counter reuse at higher isolation levels. Both writes are atomic.
 update private.billing_trial_usage_policies set reserved_tokens=reserved_tokens+p_tokens,reserved_calls=reserved_calls+1 where business_id=p_business_id;
 insert into private.billing_trial_usage_reservations(business_id,source,work_key,reserved_tokens) values(p_business_id,p_source,p_work_key,p_tokens);
 return 'reserved';
end $$;

-- ICE receipt is tied to the actual lease and attempted turn, not a browser supplied tenant.
create function public.record_preview_trial_ice_usage(p_lease_id uuid,p_qa_business_id uuid,p_actual_tokens bigint)
returns text language plpgsql security definer set search_path='' as $$
declare t public.conversation_turns%rowtype;
begin
 if p_qa_business_id is null then return 'unlinked'; end if;
 select * into t from public.conversation_turns where lease_id=p_lease_id and ice_attempt_lease=p_lease_id and status='processing' for update;
 if not found then return 'unlinked'; end if;
 if t.business_id<>p_qa_business_id then return 'not_scoped'; end if;
 return private.record_trial_usage_receipt(t.business_id,'ice',t.id::text,p_actual_tokens);
end $$;
create function public.record_trial_api_usage(p_business_id uuid,p_source text,p_work_key text,p_actual_tokens bigint)
returns text language plpgsql security definer set search_path='' as $$
begin
 if p_source is null or p_source not in ('qualify','inbound') then return 'unlinked'; end if;
 return private.record_trial_usage_receipt(p_business_id,p_source,p_work_key,p_actual_tokens);
end $$;
revoke all on function public.record_preview_trial_ice_usage(uuid,uuid,bigint),public.record_trial_api_usage(uuid,text,text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.record_preview_trial_ice_usage(uuid,uuid,bigint),public.record_trial_api_usage(uuid,text,text,bigint) to service_role;
create or replace function public.inspect_workspace_billing_status(p_business_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); t private.billing_trial_entitlements%rowtype;
 p private.billing_trial_usage_policies%rowtype;
 trial_state text:='not_started'; budget_state text:='not_configured';
 coverage text; n timestamptz;
begin
 if u is null or (select auth.role()) is distinct from 'authenticated'
    or not private.has_active_user_session() then raise exception 'Active session required' using errcode='28000'; end if;
 if not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then
  raise exception 'Verified account required' using errcode='42501';
 end if;
 perform 1 from auth.sessions s where s.user_id=u and s.id::text=(auth.jwt()->>'session_id')
   and (s.not_after is null or s.not_after>clock_timestamp()) for share;
 if not found then raise exception 'Active session required' using errcode='28000'; end if;
 perform 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=u and m.role='owner' for share;
 if not found then raise exception 'Workspace unavailable' using errcode='42501'; end if;
 n:=clock_timestamp();
 select * into t from private.billing_trial_entitlements where business_id=p_business_id;
 if found then
  trial_state:=case when not exists(select 1 from private.billing_trial_claims c where c.business_id=p_business_id and c.claimed_at=t.trial_starts_at) then 'unverified'
    when n<t.trial_starts_at then 'not_started'
    when n>=t.trial_ends_at then 'expired' else 'trialing' end;
  select * into p from private.billing_trial_usage_policies where business_id=p_business_id;
  if found then
   budget_state:=case when p.usage_hold or exists(select 1 from private.billing_trial_usage_reservations r where r.business_id=p_business_id and not exists(select 1 from private.billing_trial_usage_receipts s where s.business_id=r.business_id and s.source=r.source and s.work_key=r.work_key)) then 'usage_review_required' when not p.enabled then 'disabled'
    when p.reserved_tokens>=p.token_limit or p.reserved_calls>=p.model_call_limit then 'exhausted' else 'configured' end;
  end if;
 end if;
 coverage:=public.inspect_sandbox_payment_coverage(p_business_id);
 -- Do not return provider identifiers, owner identity, raw events or tokens.
 return jsonb_build_object('trial_status',trial_state,'trial_starts_at',t.trial_starts_at,'trial_ends_at',t.trial_ends_at,
  'budget_status',budget_state,'reserved_tokens',p.reserved_tokens::text,'token_limit',p.token_limit::text,
  'reserved_calls',p.reserved_calls::text,'model_call_limit',p.model_call_limit::text,
  'sandbox_payment_status',coverage,'access_granted',false);
end $$;
commit;
