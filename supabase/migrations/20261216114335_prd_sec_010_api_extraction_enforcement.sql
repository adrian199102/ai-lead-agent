-- PRD-SEC-010 consolidated candidate; not approved for hosted execution.

-- api_extraction_reservation.sql
-- PRD-SEC-010 draft: durable one-shot extraction admission.
-- No automatic re-admission after an ambiguous model failure.
create table private.api_extraction_reservations (
 business_id uuid not null references public.businesses(id),
 operation text not null check(operation in ('qualify','inbound')),
 event_key text not null check(length(event_key) between 1 and 200),
 payload_hash text not null check(payload_hash ~ '^[0-9a-f]{64}$'),
 lead_id uuid,
 actor_user_id uuid not null,
 actor_session_id uuid not null,
 closed_at timestamptz,
 closed_by uuid,
 closure_reason text,
 check ((closed_at is null and closed_by is null and closure_reason is null) or (closed_at is not null and closed_by is not null and closure_reason is not null and closure_reason in ('abandoned','operator_cancelled'))),
 admitted_at timestamptz not null default clock_timestamp(),
 primary key(business_id,operation,event_key),
 check((operation='qualify' and lead_id is null) or (operation='inbound' and lead_id is not null))
);
alter table private.api_extraction_reservations enable row level security;
revoke all on private.api_extraction_reservations from public,anon,authenticated,service_role;
create function public.reserve_api_extraction(p_business_id uuid,p_user_id uuid,p_session_id uuid,p_operation text,p_event_key text,p_payload_hash text,p_lead_id uuid default null)
returns text language plpgsql security definer set search_path='' as $$
declare r private.api_extraction_reservations%rowtype; h text; target uuid;
begin
 if p_business_id is null or p_user_id is null or p_session_id is null or p_operation is null or p_operation not in ('qualify','inbound') or p_event_key is null or length(p_event_key) not between 1 and 200 or p_payload_hash is null or p_payload_hash !~ '^[0-9a-f]{64}$' or (p_operation='qualify' and p_lead_id is not null) or (p_operation='inbound' and p_lead_id is null) then raise exception 'Invalid reservation' using errcode='22023'; end if;
 if public.check_backend_active_session(p_user_id,p_session_id) is distinct from true then return 'unauthorized'; end if;
 perform 1 from public.business_memberships where business_id=p_business_id and user_id=p_user_id and role in ('owner','admin','agent') for update;
 if not found then return 'forbidden'; end if;
 if p_operation='inbound' then
  if not exists(select 1 from public.leads l join public.lead_state s on s.lead_id=l.id and s.business_id=l.business_id where l.id=p_lead_id and l.business_id=p_business_id) then return 'not_found'; end if;
  select payload_hash,lead_id into h,target from public.lead_message_events where business_id=p_business_id and event_key=p_event_key;
 else
  select payload_hash,lead_id into h,target from public.inbound_events where business_id=p_business_id and event_key=p_event_key;
 end if;
 if found then
  if h is distinct from p_payload_hash or (p_operation='inbound' and target is distinct from p_lead_id) then return 'conflict'; end if;
  return 'completed';
 end if;
 insert into private.api_extraction_reservations(business_id,operation,event_key,payload_hash,lead_id,actor_user_id,actor_session_id) values(p_business_id,p_operation,p_event_key,p_payload_hash,p_lead_id,p_user_id,p_session_id) on conflict do nothing;
 if found then return 'reserved'; end if;
 select * into strict r from private.api_extraction_reservations where business_id=p_business_id and operation=p_operation and event_key=p_event_key;
 if r.payload_hash is distinct from p_payload_hash or r.lead_id is distinct from p_lead_id then return 'conflict'; end if;
 -- Recheck committed persistence after waiting on a competing reservation.
 if p_operation='inbound' then
  select payload_hash,lead_id into h,target from public.lead_message_events where business_id=p_business_id and event_key=p_event_key;
 else
  select payload_hash,lead_id into h,target from public.inbound_events where business_id=p_business_id and event_key=p_event_key;
 end if;
 if found then
  if h is distinct from p_payload_hash or (p_operation='inbound' and target is distinct from p_lead_id) then return 'conflict'; end if;
  return 'completed';
 end if;
 if r.closed_at is not null then return 'closed'; end if;
 if r.admitted_at < clock_timestamp()-interval '2 minutes' then return 'uncertain'; end if;
 return 'busy';
end $$;
revoke all on function public.reserve_api_extraction(uuid,uuid,uuid,text,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.reserve_api_extraction(uuid,uuid,uuid,text,text,text,uuid) to service_role;


-- api_extraction_authorized_persistence.sql
-- Draft: authenticated API persistence wrappers; existing service-only callers unchanged.
create function public.create_qualified_lead_authorized(p_user_id uuid,p_session_id uuid,p_business_id uuid,p_event_key text,p_payload_hash text,p_name text,p_phone text,p_message text,p_budget text,p_timeline text)
returns table(out_lead_id uuid,out_duplicate boolean) language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from auth.sessions where id=p_session_id and user_id=p_user_id and (not_after is null or not_after>clock_timestamp()) for share) then raise exception 'Active session required' using errcode='28000'; end if;
 perform 1 from public.business_memberships where business_id=p_business_id and user_id=p_user_id and role in ('owner','admin','agent') for update;
 if not found then raise exception 'Forbidden' using errcode='42501'; end if;
 if not exists(select 1 from private.api_extraction_reservations r where r.business_id=p_business_id and r.operation='qualify' and r.event_key=p_event_key and r.payload_hash=p_payload_hash and r.actor_user_id=p_user_id and r.actor_session_id=p_session_id and r.lead_id is not distinct from null::uuid and r.closed_at is null for update) and not exists(select 1 from public.inbound_events e where e.business_id=p_business_id and e.event_key=p_event_key and e.payload_hash=p_payload_hash) then raise exception 'Reservation required' using errcode='42501'; end if;
 return query select * from public.create_qualified_lead(p_business_id,p_event_key,p_payload_hash,p_name,p_phone,p_message,p_budget,p_timeline);
end $$;
revoke all on function public.create_qualified_lead_authorized(uuid,uuid,uuid,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.create_qualified_lead_authorized(uuid,uuid,uuid,text,text,text,text,text,text,text) to service_role;

create function public.append_assess_and_reply_inbound_message_authorized(p_user_id uuid,p_session_id uuid,p_business_id uuid,p_lead_id uuid,p_event_key text,p_payload_hash text,p_message text,p_budget text,p_timeline text)
returns table(out_message_id uuid,out_duplicate boolean,out_budget text,out_timeline text,out_required_fields text[],out_missing_fields text[],out_completeness_score integer,out_next_action text,out_qualification_decision text,out_outbound_message_id uuid,out_outbound_reply text) language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from auth.sessions where id=p_session_id and user_id=p_user_id and (not_after is null or not_after>clock_timestamp()) for share) then raise exception 'Active session required' using errcode='28000'; end if;
 perform 1 from public.business_memberships where business_id=p_business_id and user_id=p_user_id and role in ('owner','admin','agent') for update;
 if not found then raise exception 'Forbidden' using errcode='42501'; end if;
 if not exists(select 1 from private.api_extraction_reservations r where r.business_id=p_business_id and r.operation='inbound' and r.event_key=p_event_key and r.payload_hash=p_payload_hash and r.actor_user_id=p_user_id and r.actor_session_id=p_session_id and r.lead_id is not distinct from p_lead_id and r.closed_at is null for update) and not exists(select 1 from public.lead_message_events e where e.business_id=p_business_id and e.event_key=p_event_key and e.payload_hash=p_payload_hash and e.lead_id=p_lead_id) then raise exception 'Reservation required' using errcode='42501'; end if;
 return query select * from public.append_assess_and_reply_inbound_message(p_business_id,p_lead_id,p_event_key,p_payload_hash,p_message,p_budget,p_timeline);
end $$;
revoke all on function public.append_assess_and_reply_inbound_message_authorized(uuid,uuid,uuid,uuid,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.append_assess_and_reply_inbound_message_authorized(uuid,uuid,uuid,uuid,text,text,text,text,text) to service_role;


-- api_extraction_reconciliation.sql
-- Read-only service-role reconciliation. Never releases or re-admits an uncertain extraction.
create function public.inspect_api_extraction(p_business_id uuid,p_operation text,p_event_key text)
returns text language plpgsql security definer set search_path='' as $$
declare r private.api_extraction_reservations%rowtype; h text; target uuid;
begin
 if p_business_id is null or p_operation is null or p_operation not in ('qualify','inbound') or p_event_key is null or length(p_event_key) not between 1 and 200 then raise exception 'Invalid reconciliation request' using errcode='22023'; end if;
 select * into r from private.api_extraction_reservations where business_id=p_business_id and operation=p_operation and event_key=p_event_key;
 if not found then return 'not_reserved'; end if;
 if p_operation='qualify' then
  select payload_hash,lead_id into h,target from public.inbound_events where business_id=p_business_id and event_key=p_event_key;
 else
  select payload_hash,lead_id into h,target from public.lead_message_events where business_id=p_business_id and event_key=p_event_key;
 end if;
 if found then
  if h is distinct from r.payload_hash or (p_operation='inbound' and target is distinct from r.lead_id) then return 'conflict'; end if;
  return 'completed';
 end if;
 if r.closed_at is not null then return 'closed'; end if;
 if r.admitted_at < clock_timestamp()-interval '2 minutes' then return 'uncertain'; end if;
 return 'busy';
end $$;
revoke all on function public.inspect_api_extraction(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.inspect_api_extraction(uuid,text,text) to service_role;


-- api_extraction_controlled_recovery.sql
-- Terminal closure, not retry. Apply after reservation foundation, before wrappers.
create function public.close_abandoned_api_extraction(p_business_id uuid,p_user_id uuid,p_session_id uuid,p_operation text,p_event_key text,p_reason text)
returns text language plpgsql security definer set search_path='' as $$
declare r private.api_extraction_reservations%rowtype;
begin
 if p_reason is null or p_reason not in ('abandoned','operator_cancelled') then raise exception 'Invalid closure reason' using errcode='22023'; end if;
 if not exists(select 1 from auth.sessions where id=p_session_id and user_id=p_user_id and (not_after is null or not_after>clock_timestamp()) for share) then return 'unauthorized'; end if;
 perform 1 from public.business_memberships where business_id=p_business_id and user_id=p_user_id and role in ('owner','admin') for update;
 if not found then return 'forbidden'; end if;
 select * into r from private.api_extraction_reservations where business_id=p_business_id and operation=p_operation and event_key=p_event_key for update;
 if not found then return 'not_reserved'; end if;
 if (p_operation='qualify' and exists(select 1 from public.inbound_events where business_id=p_business_id and event_key=p_event_key)) or (p_operation='inbound' and exists(select 1 from public.lead_message_events where business_id=p_business_id and event_key=p_event_key)) then return 'persisted'; end if;
 if r.closed_at is not null then return 'closed'; end if;
 if r.admitted_at >= clock_timestamp()-interval '2 minutes' then return 'busy'; end if;
 update private.api_extraction_reservations set closed_at=clock_timestamp(),closed_by=p_user_id,closure_reason=p_reason where business_id=p_business_id and operation=p_operation and event_key=p_event_key;
 return 'closed';
end $$;
revoke all on function public.close_abandoned_api_extraction(uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.close_abandoned_api_extraction(uuid,uuid,uuid,text,text,text) to service_role;

