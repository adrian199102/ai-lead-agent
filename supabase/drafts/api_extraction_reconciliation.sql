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
