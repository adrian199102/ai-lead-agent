-- Authorize a non-model human handover on an exclusive guarded lease.
create function public.authorize_ice_handover(p_lease_id uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare t public.conversation_turns%rowtype; s public.website_chat_sessions%rowtype; reason text;
begin
 select * into t from public.conversation_turns where lease_id=p_lease_id;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 select * into s from public.website_chat_sessions where id=t.session_id and business_id=t.business_id for update;
 if not found or s.expires_at<=clock_timestamp() or s.contact_consent is distinct from true or not exists(select 1 from public.website_chat_widgets w where w.id=s.widget_id and w.business_id=s.business_id and w.enabled) then raise exception 'Session unavailable' using errcode='42501'; end if;
 select * into t from public.conversation_turns where id=t.id and lease_id=p_lease_id and status='processing' and lease_expires_at>clock_timestamp() for update;
 if not found or not t.ice_guarded_protocol then raise exception 'Guarded lease unavailable' using errcode='42501'; end if;
 if t.ice_attempt_lease=p_lease_id then raise exception 'Model already authorized' using errcode='22023'; end if;
 if t.ice_denial_lease=p_lease_id then return jsonb_build_object('allow',false,'reason',t.ice_denial_reason); end if;
 reason:=case when s.ice_status='active' then 'human_review' else s.ice_status end;
 update public.conversation_turns set ice_denial_lease=p_lease_id,ice_denial_reason=reason where id=t.id;
 return jsonb_build_object('allow',false,'reason',reason);
end $$;
revoke all on function public.authorize_ice_handover(uuid) from public,anon,authenticated;
grant execute on function public.authorize_ice_handover(uuid) to service_role;