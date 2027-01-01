-- Reason-aware handover; requires protocol gate and explicit handover.
create or replace function public.complete_guarded_ice_turn(p_lease_id uuid,p_message text,p_reply text,p_budget text,p_timeline text,p_input_tokens integer,p_output_tokens integer,p_processing_time_ms integer,p_model text,p_requires_human_review boolean,p_productive boolean,p_fallback boolean,p_denial_reason text default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare t public.conversation_turns%rowtype; s public.website_chat_sessions%rowtype; reason text; actual bigint; r jsonb; dispatched boolean; escalate boolean:=false;
begin
 select * into t from public.conversation_turns where lease_id=p_lease_id;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 select * into s from public.website_chat_sessions where id=t.session_id and business_id=t.business_id for update;
 if not found then raise exception 'Session unavailable' using errcode='42501'; end if;
 select * into t from public.conversation_turns where id=t.id and lease_id=p_lease_id for update;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 if t.status='completed' then
  return ice_private.complete_conversation_turn(p_lease_id,p_message,p_reply,p_budget,p_timeline,p_input_tokens,p_output_tokens,p_processing_time_ms,p_model,p_requires_human_review);
 end if;
 if t.status<>'processing' or t.lease_expires_at<=clock_timestamp() then raise exception 'Lease unavailable' using errcode='42501'; end if;
 if exists(select 1 from public.website_chat_widgets where id=s.widget_id and ice_guardrails_required) and not t.ice_guarded_protocol then raise exception 'Guarded protocol required' using errcode='42501'; end if;
 dispatched:=coalesce(t.ice_attempt_lease=p_lease_id,false);
 if dispatched then
  if p_denial_reason is not null or s.ice_status<>'active' then raise exception 'Invalid completion'; end if;
  if p_input_tokens>=0 and p_output_tokens>=0 then
   actual:=p_input_tokens::bigint+p_output_tokens;
   s.ice_accounted_tokens:=s.ice_accounted_tokens-t.ice_reserved_tokens+actual;
  end if;
  s.ice_unproductive:=case when p_productive is true and p_fallback is false then 0 else s.ice_unproductive+1 end;
  s.ice_failures:=case when p_fallback is false then 0 else s.ice_failures+1 end;
  reason:=case when actual>t.ice_reserved_tokens then 'usage_overrun' when p_requires_human_review is true then 'human_review' when s.ice_failures>=2 then 'model_failure' when s.ice_unproductive>=3 then 'no_progress' when s.ice_accounted_tokens>=7000 then 'token_limit' when s.ice_attempts>=15 then 'turn_limit' end;
  if p_productive is distinct from true or p_fallback is distinct from false or reason is not null then p_budget:=null; p_timeline:=null; end if;
 else
  if p_denial_reason is null or p_denial_reason not in ('turn_limit','token_limit','no_progress','model_failure','human_follow_up','human_review','completed','blocked') then raise exception 'Missing valid authorization or denial'; end if;
  if t.ice_denial_lease is distinct from p_lease_id or t.ice_denial_reason is distinct from p_denial_reason then raise exception 'Unverified denial' using errcode='22023'; end if;
  if s.ice_status in ('completed','blocked') then
   if p_denial_reason is distinct from s.ice_status then raise exception 'Unverified closed status' using errcode='22023'; end if;
   if p_message is null or length(trim(p_message)) not between 1 and 4000 or t.payload_hash<>encode(extensions.digest(convert_to(trim(p_message),'UTF8'),'sha256'),'hex') then raise exception 'Payload mismatch' using errcode='22023'; end if;
   -- Closed requests do not create messages, assessments or tasks.
   update public.conversation_turns set status='failed' where id=t.id;
   return jsonb_build_object('leadId',s.lead_id,'reply','This conversation is closed. AI assistance is unavailable.','completeness',null,'nextAction','complete','requiresHumanReview',false,'iceStatus',s.ice_status,'iceReason',s.ice_reason);
  end if;
  if s.ice_status not in ('active','human_follow_up') then raise exception 'Conversation closed'; end if;
  reason:=coalesce(s.ice_reason,p_denial_reason);
  p_budget:=null; p_timeline:=null; p_input_tokens:=null; p_output_tokens:=null; p_model:=null;
 end if;
 if reason is not null then
  escalate:=s.ice_status='active';
  s.ice_status:='human_follow_up'; s.ice_reason:=reason; s.ice_suspended_at:=coalesce(s.ice_suspended_at,now());
  p_reply:='AI assistance is paused. Your message has been recorded.';
 end if;
 r:=ice_private.complete_conversation_turn(p_lease_id,p_message,p_reply,p_budget,p_timeline,p_input_tokens,p_output_tokens,p_processing_time_ms,p_model,escalate);
 -- A finalized qualification cannot create a new follow-up. Keep AI suspended
 -- without advertising a task that was never created.
 if escalate and r->>'nextAction' is distinct from 'human_follow_up' then
  s.ice_status:='completed';
  r:=r||jsonb_build_object('requiresHumanReview',false);
 end if;
 -- Use the verified escalation reason, after persistence, and keep stored reply and replay identical.
 if reason is not null and (reason <> 'human_review' or not escalate or s.ice_status='completed') then
  p_reply:=case
   when s.ice_status='completed' then 'AI assistance is paused. I cannot arrange a new follow-up through this conversation.'
   when r->>'nextAction' is distinct from 'human_follow_up' then 'AI assistance is paused. Your message has been recorded.'
   when not escalate then 'Your conversation is awaiting human review. I cannot confirm a response time.'
   when reason in ('token_limit','turn_limit') then 'AI assistance has reached its session limit. Your conversation has been saved for human review. I cannot confirm a response time.'
   else 'I am unable to continue assisting automatically. Your conversation has been saved for human review. I cannot confirm a response time.'
  end;
  update public.messages set message=p_reply where id=(select outbound_message_id from public.conversation_turns where id=t.id) and business_id=t.business_id and direction='outbound';
  r:=r||jsonb_build_object('reply',p_reply);
 end if;
 update public.website_chat_sessions set ice_status=s.ice_status,ice_reason=s.ice_reason,ice_suspended_at=s.ice_suspended_at,ice_accounted_tokens=s.ice_accounted_tokens,ice_unproductive=s.ice_unproductive,ice_failures=s.ice_failures where id=s.id and business_id=s.business_id;
 r:=r||jsonb_build_object('iceStatus',s.ice_status,'iceReason',s.ice_reason);
 update public.conversation_turns set result=r where id=t.id;
 return r;
end $$;
revoke all on function public.complete_guarded_ice_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.complete_guarded_ice_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean,boolean,boolean,text) to service_role;
