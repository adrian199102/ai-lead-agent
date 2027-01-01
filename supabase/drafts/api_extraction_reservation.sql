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
