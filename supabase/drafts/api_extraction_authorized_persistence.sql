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
