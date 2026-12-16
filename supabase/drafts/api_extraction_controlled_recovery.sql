-- Terminal closure, not retry. Apply after reservation foundation, before wrappers.
alter table private.api_extraction_reservations add column closed_at timestamptz, add column closed_by uuid, add column closure_reason text;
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
