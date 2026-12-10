set local lock_timeout='3s';
-- Draft: validate in isolated database before applying to shared environment.
alter table public.human_follow_ups alter column created_by drop not null;
alter table public.human_follow_ups add column creation_source text not null default 'human';
alter table public.human_follow_ups add constraint follow_up_creation_actor_check check ((creation_source='human' and created_by is not null) or (creation_source='ice' and created_by is null));
alter table public.human_follow_up_events alter column actor_id drop not null;
alter table public.human_follow_up_events add column actor_source text not null default 'human';
alter table public.human_follow_up_events add constraint follow_up_event_actor_check check ((actor_source='human' and actor_id is not null) or (actor_source='ice' and actor_id is null));
create or replace function public.complete_conversation_turn(p_lease_id uuid,p_message text,p_reply text,p_budget text default null,p_timeline text default null,p_input_tokens integer default null,p_output_tokens integer default null,p_processing_time_ms integer default null,p_model text default null,p_requires_human_review boolean default false) returns jsonb language plpgsql security invoker set search_path='' as $$
declare t public.conversation_turns%rowtype; s public.website_chat_sessions%rowtype; a record; c record; inbound_id uuid; outbound_id uuid; event_id text; response jsonb; next_step text; score integer; f public.human_follow_ups%rowtype; decision text; final_reply text; owner_id uuid;
begin
 select * into t from public.conversation_turns where lease_id=p_lease_id;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 select * into s from public.website_chat_sessions where id=t.session_id and business_id=t.business_id for update;
 if not found or s.expires_at<=now() or s.contact_consent is distinct from true or not exists(select 1 from public.website_chat_widgets w where w.id=s.widget_id and w.business_id=s.business_id and w.enabled) then raise exception 'Session unavailable' using errcode='42501'; end if;
 select * into t from public.conversation_turns where id=t.id and lease_id=p_lease_id for update;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 if p_message is null or length(trim(p_message)) not between 1 and 4000 or t.payload_hash<>encode(extensions.digest(convert_to(trim(p_message),'UTF8'),'sha256'),'hex') then raise exception 'Payload mismatch' using errcode='22023'; end if;
 if t.status='completed' then return t.result; end if;
 if t.status<>'processing' or t.lease_expires_at<=clock_timestamp() or s.message_count>=100 then raise exception 'Lease unavailable' using errcode='42501'; end if;
 if p_reply is null or length(trim(p_reply)) not between 1 and 2000 or length(p_budget)>200 or length(p_timeline)>200 then raise exception 'Invalid response' using errcode='22023'; end if;
 event_id:='ice-'||s.id::text||'-'||t.event_key;
 if s.lead_id is null then
 select * into c from public.create_qualified_lead(s.business_id,event_id,t.payload_hash,'Website visitor',case when s.preferred_contact_method='phone' then s.contact_detail else null end,trim(p_message),p_budget,p_timeline);
 if c.out_duplicate then raise exception 'Unexpected duplicate'; end if;
 s.lead_id:=c.out_lead_id;
 update public.leads set source_channel='website',preferred_contact_method=s.preferred_contact_method,contact_email=case when s.preferred_contact_method='email' then s.contact_detail else null end,contact_consent=s.contact_consent,contact_consented_at=s.contact_consented_at where id=s.lead_id and business_id=s.business_id;
 select id into strict inbound_id from public.messages where business_id=s.business_id and lead_id=s.lead_id and direction='inbound';
 select completeness_score,next_action into strict score,next_step from public.qualification_assessments where business_id=s.business_id and lead_id=s.lead_id and policy_version=1;
 else
 select * into a from public.append_and_assess_inbound_message(s.business_id,s.lead_id,event_id,t.payload_hash,trim(p_message),p_budget,p_timeline);
 if a.out_duplicate then raise exception 'Unexpected duplicate'; end if;
 inbound_id:=a.out_message_id; score:=a.out_completeness_score; next_step:=a.out_next_action;
 end if;
 final_reply:=trim(p_reply);
 select qualification_decision into strict decision from public.qualification_assessments where business_id=s.business_id and lead_id=s.lead_id and policy_version=1 for update;
 select * into f from public.human_follow_ups where business_id=s.business_id and lead_id=s.lead_id for update;
 if decision='pending' and p_requires_human_review is true then
   select user_id into owner_id from public.business_memberships where business_id=s.business_id and role='owner' order by user_id limit 1;
   if f.id is null then
     insert into public.human_follow_ups(business_id,lead_id,question,creation_source,assigned_to) values(s.business_id,s.lead_id,left(trim(p_message),2000),'ice',owner_id) returning * into f;
     insert into public.human_follow_up_events(follow_up_id,business_id,lead_id,actor_source,action,note) values(f.id,s.business_id,s.lead_id,'ice','assign',case when owner_id is null then 'Automatically queued by ICE; no workspace owner available' else 'Automatically queued by ICE; assigned to workspace owner' end);
   elsif f.status='resolved' then
     update public.human_follow_ups set status='open',assigned_to=owner_id,question=left(trim(p_message),2000),response=null,resolved_by=null,resolved_at=null,due_at=null,updated_at=now() where id=f.id returning * into f;
     insert into public.human_follow_up_events(follow_up_id,business_id,lead_id,actor_source,action,note) values(f.id,s.business_id,s.lead_id,'ice','reopen',case when owner_id is null then 'ICE reopened follow-up; no workspace owner available' else 'ICE reopened follow-up; assigned to workspace owner' end);
   end if;
   final_reply:='I have recorded your request for human follow-up. Your conversation details are available for review. I cannot confirm a response time.';
 elsif p_requires_human_review is true then
   final_reply:='I understand you would like human assistance. I cannot arrange a new follow-up through this conversation.';
 end if;
 if decision='pending' and f.status='open' then
   next_step:='human_follow_up';
   update public.qualification_assessments set next_action=next_step where business_id=s.business_id and lead_id=s.lead_id and policy_version=1;
   update public.leads set stage='needs_info' where business_id=s.business_id and id=s.lead_id;
 end if;
 update public.messages set channel='website',external_message_id=event_id where id=inbound_id and business_id=s.business_id and lead_id=s.lead_id;
 insert into public.messages(business_id,lead_id,direction,message,channel) values(s.business_id,s.lead_id,'outbound',final_reply,'website') returning id into outbound_id;
 insert into public.lead_outbound_replies(inbound_message_id,outbound_message_id,business_id,lead_id,next_action) values(inbound_id,outbound_id,s.business_id,s.lead_id,next_step);
 update public.leads set message_count=coalesce(message_count,0)+1 where id=s.lead_id and business_id=s.business_id;
 update public.website_chat_sessions set lead_id=s.lead_id,message_count=message_count+1,last_message_at=now() where id=s.id;
 response:=jsonb_build_object('leadId',s.lead_id,'reply',final_reply,'completeness',score,'nextAction',next_step,'requiresHumanReview',p_requires_human_review);
 update public.conversation_turns set status='completed',inbound_message_id=inbound_id,outbound_message_id=outbound_id,result=response,model=p_model,input_tokens=p_input_tokens,output_tokens=p_output_tokens,processing_time_ms=p_processing_time_ms,completed_at=now() where id=t.id;
 return response;
end $$;
revoke all on function public.complete_conversation_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean) from public,anon,authenticated;
grant execute on function public.complete_conversation_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean) to service_role;

-- Draft: additive guardrail state; not an applied migration.
alter table public.website_chat_sessions
 add column ice_status text not null default 'active' check (ice_status in ('active','human_follow_up','blocked','completed')),
 add column ice_attempts integer not null default 0 check (ice_attempts>=0),
 add column ice_accounted_tokens bigint not null default 0 check (ice_accounted_tokens>=0),
 add column ice_unproductive integer not null default 0 check (ice_unproductive>=0),
 add column ice_failures integer not null default 0 check (ice_failures>=0),
 add column ice_reason text,
 add column ice_suspended_at timestamptz,
 add constraint ice_suspension_state_check check ((ice_status='active' and ice_suspended_at is null and ice_reason is null) or (ice_status<>'active' and ice_suspended_at is not null and ice_reason is not null));
alter table public.conversation_turns
 add column ice_reserved_tokens integer check (ice_reserved_tokens between 1 and 7000),
 add column ice_attempt_lease uuid,
 add column ice_denial_lease uuid,
 add column ice_denial_reason text,
 add constraint ice_reservation_pair_check check ((ice_reserved_tokens is null)=(ice_attempt_lease is null));
-- Charge historical turns including ambiguous failed or processing attempts.
-- Missing usage is conservatively charged the entire allowance.
update public.website_chat_sessions s set ice_attempts=a.attempts,ice_accounted_tokens=a.tokens
from (select session_id,business_id,count(*)::integer as attempts,sum(case when input_tokens is null or output_tokens is null then 7000::bigint else input_tokens::bigint+output_tokens end) as tokens from public.conversation_turns group by session_id,business_id) a
where s.id=a.session_id and s.business_id=a.business_id;
-- A reservation is charged durably before dispatch. No refunds on ambiguous failures.
-- A second call with the same lease must never authorize another model dispatch.
create function public.reserve_ice_model_attempt(p_lease_id uuid,p_tokens integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare t public.conversation_turns%rowtype; s public.website_chat_sessions%rowtype; reason text;
begin
 if p_tokens is null or p_tokens<1 then raise exception 'Invalid allowance' using errcode='22023'; end if;
 select * into t from public.conversation_turns where lease_id=p_lease_id;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 select * into s from public.website_chat_sessions where id=t.session_id and business_id=t.business_id for update;
 if not found or s.expires_at<=clock_timestamp() or not s.contact_consent or not exists(select 1 from public.website_chat_widgets w where w.id=s.widget_id and w.business_id=s.business_id and w.enabled) then raise exception 'Session unavailable' using errcode='42501'; end if;
 select * into t from public.conversation_turns where id=t.id and lease_id=p_lease_id and status='processing' and lease_expires_at>clock_timestamp() for update;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 if t.ice_denial_lease=p_lease_id then return jsonb_build_object('allow',false,'reason',t.ice_denial_reason); end if;
 if t.ice_attempt_lease=p_lease_id then return jsonb_build_object('allow',false,'reason','already_reserved'); end if;
 reason:=case when s.ice_status<>'active' then s.ice_status when s.ice_attempts>=15 then 'turn_limit' when s.ice_accounted_tokens+p_tokens>7000 then 'token_limit' when s.ice_unproductive>=3 then 'no_progress' when s.ice_failures>=2 then 'model_failure' end;
 if reason is not null then
 update public.conversation_turns set ice_denial_lease=p_lease_id,ice_denial_reason=reason where id=t.id;
 return jsonb_build_object('allow',false,'reason',reason); end if;
 update public.website_chat_sessions set ice_attempts=ice_attempts+1,ice_accounted_tokens=ice_accounted_tokens+p_tokens where id=s.id and business_id=s.business_id;
 update public.conversation_turns set ice_reserved_tokens=p_tokens,ice_attempt_lease=p_lease_id where id=t.id;
 return jsonb_build_object('allow',true,'reservedTokens',p_tokens);
end $$;
revoke all on function public.reserve_ice_model_attempt(uuid,integer) from public,anon,authenticated;
grant execute on function public.reserve_ice_model_attempt(uuid,integer) to service_role;


-- Draft, requires ice_guardrail_state.sql and ice_human_handover.sql.
-- Complete under the same session/turn locks as reservation. Legacy completion remains unchanged.
create function public.complete_guarded_ice_turn(p_lease_id uuid,p_message text,p_reply text,p_budget text,p_timeline text,p_input_tokens integer,p_output_tokens integer,p_processing_time_ms integer,p_model text,p_requires_human_review boolean,p_productive boolean,p_fallback boolean,p_denial_reason text default null) returns jsonb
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
  return public.complete_conversation_turn(p_lease_id,p_message,p_reply,p_budget,p_timeline,p_input_tokens,p_output_tokens,p_processing_time_ms,p_model,p_requires_human_review);
 end if;
 if t.status<>'processing' or t.lease_expires_at<=clock_timestamp() then raise exception 'Lease unavailable' using errcode='42501'; end if;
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
 r:=public.complete_conversation_turn(p_lease_id,p_message,p_reply,p_budget,p_timeline,p_input_tokens,p_output_tokens,p_processing_time_ms,p_model,escalate);
 -- A finalized qualification cannot create a new follow-up. Keep AI suspended
 -- without advertising a task that was never created.
 if escalate and r->>'nextAction' is distinct from 'human_follow_up' then
  s.ice_status:='completed';
  r:=r||jsonb_build_object('requiresHumanReview',false);
 end if;
 update public.website_chat_sessions set ice_status=s.ice_status,ice_reason=s.ice_reason,ice_suspended_at=s.ice_suspended_at,ice_accounted_tokens=s.ice_accounted_tokens,ice_unproductive=s.ice_unproductive,ice_failures=s.ice_failures where id=s.id and business_id=s.business_id;
 r:=r||jsonb_build_object('iceStatus',s.ice_status,'iceReason',s.ice_reason);
 update public.conversation_turns set result=r where id=t.id;
 return r;
end $$;
revoke all on function public.complete_guarded_ice_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.complete_guarded_ice_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean,boolean,boolean,text) to service_role;


-- Draft: authenticated workspace-scoped monitoring; no session secrets exposed.
create function public.list_ice_monitoring(p_business_id uuid) returns table(session_id uuid,lead_id uuid,ice_status text,ice_reason text,ice_attempts integer,ice_accounted_tokens bigint,ice_unproductive integer,ice_failures integer,follow_up_status text,assigned_to uuid)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=auth.uid() and m.role in ('owner','admin')) then raise exception 'Access denied' using errcode='42501'; end if;
 return query select s.id,s.lead_id,s.ice_status,s.ice_reason,s.ice_attempts,s.ice_accounted_tokens,s.ice_unproductive,s.ice_failures,f.status,f.assigned_to from public.website_chat_sessions s left join public.human_follow_ups f on f.business_id=s.business_id and f.lead_id=s.lead_id where s.business_id=p_business_id and s.lead_id is not null order by s.last_message_at desc nulls last limit 100;
end $$;
revoke all on function public.list_ice_monitoring(uuid) from public,anon,authenticated;
grant execute on function public.list_ice_monitoring(uuid) to authenticated;


-- Preview-scoped protocol gate; default off for existing widgets.
alter table public.website_chat_widgets add column ice_guardrails_required boolean not null default false;
-- Preserve existing client settings privileges, but never grant writes to the protocol gate.
revoke insert, update on public.website_chat_widgets from public, anon, authenticated;
grant insert (id,business_id,enabled,created_at), update (id,business_id,enabled,created_at) on public.website_chat_widgets to authenticated;
do $gate_acl$
begin
 if has_column_privilege('authenticated','public.website_chat_widgets','ice_guardrails_required','INSERT')
 or has_column_privilege('authenticated','public.website_chat_widgets','ice_guardrails_required','UPDATE')
 or has_column_privilege('anon','public.website_chat_widgets','ice_guardrails_required','INSERT')
 or has_column_privilege('anon','public.website_chat_widgets','ice_guardrails_required','UPDATE')
 or not has_column_privilege('authenticated','public.website_chat_widgets','enabled','UPDATE')
 or not has_column_privilege('service_role','public.website_chat_widgets','ice_guardrails_required','UPDATE')
 then raise exception 'Unsafe ICE widget gate privileges'; end if;
end $gate_acl$;

alter table public.conversation_turns add column ice_guarded_protocol boolean not null default false;
create function public.reserve_guarded_conversation_turn(p_widget_id uuid,p_token_hash text,p_event_key text,p_message text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.website_chat_sessions%rowtype; t public.conversation_turns%rowtype; h text;
begin
 if p_event_key is null or p_event_key !~ '^[a-zA-Z0-9_-]{8,100}$' or p_message is null or length(trim(p_message)) not between 1 and 4000 then raise exception 'Invalid message' using errcode='22023'; end if;
 perform 1 from public.website_chat_widgets where id=p_widget_id for share;
 select * into s from public.website_chat_sessions where widget_id=p_widget_id and token_hash=p_token_hash for update;
 if not found or s.expires_at<=now() or s.contact_consent is distinct from true or not exists(select 1 from public.website_chat_widgets w where w.id=s.widget_id and w.business_id=s.business_id and w.enabled) then raise exception 'Session unavailable' using errcode='42501'; end if;
 h:=encode(extensions.digest(convert_to(trim(p_message),'UTF8'),'sha256'),'hex');
 select * into t from public.conversation_turns where session_id=s.id and event_key=p_event_key;
 if found then
 if t.payload_hash<>h then raise exception 'Event conflict' using errcode='23505'; end if;
 if t.status='completed' then return jsonb_build_object('status','completed','result',t.result); end if;
 end if;
 update public.conversation_turns set status='failed' where session_id=s.id and status='processing' and lease_expires_at<=now();
 if exists(select 1 from public.conversation_turns where session_id=s.id and status='processing') then return jsonb_build_object('status','busy'); end if;
 if s.ice_status in ('completed','blocked') then raise exception 'Conversation closed' using errcode='22023'; end if;
 if s.message_count>=100 or (s.last_message_at>now()-interval '1 second') then raise exception 'Session limit' using errcode='22023'; end if;
 insert into public.conversation_turns(business_id,session_id,event_key,payload_hash) values(s.business_id,s.id,p_event_key,h)
 on conflict(session_id,event_key) do update set status='processing',lease_id=gen_random_uuid(),lease_expires_at=now()+interval '30 seconds' returning * into t;
 update public.conversation_turns set ice_guarded_protocol=true where id=t.id;
 return jsonb_build_object('status','reserved','id',t.lease_id);
end $$;
create or replace function public.reserve_conversation_turn(p_widget_id uuid,p_token_hash text,p_event_key text,p_message text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.website_chat_sessions%rowtype; t public.conversation_turns%rowtype; h text;
begin
 if p_event_key is null or p_event_key !~ '^[a-zA-Z0-9_-]{8,100}$' or p_message is null or length(trim(p_message)) not between 1 and 4000 then raise exception 'Invalid message' using errcode='22023'; end if;
 perform 1 from public.website_chat_widgets where id=p_widget_id for share;
 select * into s from public.website_chat_sessions where widget_id=p_widget_id and token_hash=p_token_hash for update;
 if not found or s.expires_at<=now() or s.contact_consent is distinct from true or not exists(select 1 from public.website_chat_widgets w where w.id=s.widget_id and w.business_id=s.business_id and w.enabled) then raise exception 'Session unavailable' using errcode='42501'; end if;
 h:=encode(extensions.digest(convert_to(trim(p_message),'UTF8'),'sha256'),'hex');
 select * into t from public.conversation_turns where session_id=s.id and event_key=p_event_key;
 if found then
 if t.payload_hash<>h then raise exception 'Event conflict' using errcode='23505'; end if;
 if t.status='completed' then return jsonb_build_object('status','completed','result',t.result); end if;
 end if;
 if exists(select 1 from public.website_chat_widgets where id=s.widget_id and ice_guardrails_required) then raise exception 'Guarded protocol required' using errcode='42501'; end if;
 update public.conversation_turns set status='failed' where session_id=s.id and status='processing' and lease_expires_at<=now();
 if exists(select 1 from public.conversation_turns where session_id=s.id and status='processing') then return jsonb_build_object('status','busy'); end if;
 if s.message_count>=100 or (s.last_message_at>now()-interval '1 second') then raise exception 'Session limit' using errcode='22023'; end if;
 insert into public.conversation_turns(business_id,session_id,event_key,payload_hash) values(s.business_id,s.id,p_event_key,h)
 on conflict(session_id,event_key) do update set status='processing',lease_id=gen_random_uuid(),lease_expires_at=now()+interval '30 seconds',ice_guarded_protocol=false returning * into t;
 return jsonb_build_object('status','reserved','id',t.lease_id);
end $$;
revoke all on function public.reserve_guarded_conversation_turn(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.reserve_guarded_conversation_turn(uuid,text,text,text) to service_role;

create or replace function public.get_conversation_context(p_lease_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.website_chat_sessions%rowtype; t public.conversation_turns%rowtype; h jsonb; st jsonb; k jsonb;
begin
select * into t from public.conversation_turns where lease_id=p_lease_id and status='processing' and lease_expires_at>clock_timestamp();
if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
select * into s from public.website_chat_sessions where id=t.session_id and business_id=t.business_id and expires_at>now() and contact_consent=true;
if not found or not exists(select 1 from public.website_chat_widgets w where w.id=s.widget_id and w.business_id=s.business_id and w.enabled) then raise exception 'Session unavailable' using errcode='42501'; end if;
if exists(select 1 from public.website_chat_widgets where id=s.widget_id and ice_guardrails_required) and not t.ice_guarded_protocol then raise exception 'Guarded protocol required' using errcode='42501'; end if;
select coalesce(jsonb_agg(jsonb_build_object('direction',q.direction,'message',q.message) order by q.created_at,q.id),'[]'::jsonb) into h from (select id,direction,message,created_at from public.messages where business_id=t.business_id and lead_id=s.lead_id order by created_at desc,id desc limit 12) q;
select jsonb_build_object('budget',budget,'timeline',timeline) into st from public.lead_state where business_id=t.business_id and lead_id=s.lead_id;
select coalesce(jsonb_agg(q.title||': '||q.content order by q.updated_at desc,q.id),'[]'::jsonb) into k from (select id,title,content,updated_at from public.business_knowledge where business_id=t.business_id and is_active order by updated_at desc,id limit 10) q;
return jsonb_build_object('history',h,'state',coalesce(st,'{}'::jsonb),'knowledge',k);
end $$;
revoke all on function public.get_conversation_context(uuid) from public,anon,authenticated;
grant execute on function public.get_conversation_context(uuid) to service_role;
-- Internal persistence is not exposed through the public RPC schema.
create schema if not exists ice_private;
revoke all on schema ice_private from public,anon,authenticated;
grant usage on schema ice_private to service_role;
alter function public.complete_conversation_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean) set schema ice_private;
revoke all on function ice_private.complete_conversation_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean) from public,anon,authenticated;
grant execute on function ice_private.complete_conversation_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean) to service_role;
create function public.complete_conversation_turn(p_lease_id uuid,p_message text,p_reply text,p_budget text default null,p_timeline text default null,p_input_tokens integer default null,p_output_tokens integer default null,p_processing_time_ms integer default null,p_model text default null,p_requires_human_review boolean default false) returns jsonb language plpgsql security invoker set search_path='' as $$
declare t public.conversation_turns%rowtype; s public.website_chat_sessions%rowtype;
begin
 select * into t from public.conversation_turns where lease_id=p_lease_id;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 select * into s from public.website_chat_sessions where id=t.session_id and business_id=t.business_id for update;
 select * into t from public.conversation_turns where id=t.id and lease_id=p_lease_id for update;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 if t.status<>'completed' and (t.ice_guarded_protocol or exists(select 1 from public.website_chat_widgets where id=s.widget_id and ice_guardrails_required)) then raise exception 'Guarded completion required' using errcode='42501'; end if;
 return ice_private.complete_conversation_turn(p_lease_id,p_message,p_reply,p_budget,p_timeline,p_input_tokens,p_output_tokens,p_processing_time_ms,p_model,p_requires_human_review);
end $$;
revoke all on function public.complete_conversation_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean) from public,anon,authenticated;
grant execute on function public.complete_conversation_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean) to service_role;
-- Draft, requires ice_guardrail_state.sql and ice_human_handover.sql.
-- Complete under the same session/turn locks as reservation. Legacy completion remains unchanged.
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
 update public.website_chat_sessions set ice_status=s.ice_status,ice_reason=s.ice_reason,ice_suspended_at=s.ice_suspended_at,ice_accounted_tokens=s.ice_accounted_tokens,ice_unproductive=s.ice_unproductive,ice_failures=s.ice_failures where id=s.id and business_id=s.business_id;
 r:=r||jsonb_build_object('iceStatus',s.ice_status,'iceReason',s.ice_reason);
 update public.conversation_turns set result=r where id=t.id;
 return r;
end $$;
revoke all on function public.complete_guarded_ice_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.complete_guarded_ice_turn(uuid,text,text,text,text,integer,integer,integer,text,boolean,boolean,boolean,text) to service_role;

-- Activation must serialize with reservations and refuse outstanding legacy leases.
create function public.require_ice_guardrails(p_widget_id uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.website_chat_widgets where id=p_widget_id for update;
 if not found then raise exception 'Widget unavailable' using errcode='42501'; end if;
 if exists(select 1 from public.conversation_turns t join public.website_chat_sessions s on s.id=t.session_id and s.business_id=t.business_id where s.widget_id=p_widget_id and t.status='processing' and not t.ice_guarded_protocol) then
  raise exception 'Outstanding legacy reservations must be drained before activation' using errcode='55000';
 end if;
 update public.website_chat_widgets set ice_guardrails_required=true where id=p_widget_id;
end $$;
revoke all on function public.require_ice_guardrails(uuid) from public,anon,authenticated;
grant execute on function public.require_ice_guardrails(uuid) to service_role;
