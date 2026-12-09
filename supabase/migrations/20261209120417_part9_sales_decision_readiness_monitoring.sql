-- Part 9 release candidate: deploy atomically only after explicit hosted approval.
-- Draft only: isolated regression required before hosted deployment.
-- Keep legacy RPC signatures unchanged. Only guarded turns receive advisory metadata.
create or replace function public.complete_guarded_ice_turn_with_sales_decision(
 p_lease_id uuid,p_message text,p_reply text,p_budget text,p_timeline text,
 p_input_tokens integer,p_output_tokens integer,p_processing_time_ms integer,p_model text,
 p_requires_human_review boolean,p_productive boolean,p_fallback boolean,p_denial_reason text,
 p_sales_action text,p_sales_reason text
) returns jsonb language plpgsql security invoker set search_path='' as $function$
declare t public.conversation_turns%rowtype; r jsonb; was_completed boolean; a text; reason text; qualification text; readiness text; readiness_reason text; budget_known boolean; timeline_known boolean;
begin
 -- Match existing session-before-turn lock ordering.
 select * into t from public.conversation_turns where lease_id=p_lease_id;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 perform 1 from public.website_chat_sessions where id=t.session_id and business_id=t.business_id for update;
 if not found then raise exception 'Session unavailable' using errcode='42501'; end if;
 select * into t from public.conversation_turns where id=t.id and lease_id=p_lease_id for update;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 was_completed:=t.status='completed';
 r:=public.complete_guarded_ice_turn(p_lease_id,p_message,p_reply,p_budget,p_timeline,p_input_tokens,p_output_tokens,p_processing_time_ms,p_model,p_requires_human_review,p_productive,p_fallback,p_denial_reason);
 -- Never backfill or mutate a replay, or record metadata on a closed/failed turn.
 if was_completed or not exists(select 1 from public.conversation_turns where id=t.id and business_id=t.business_id and status='completed') then return r; end if;
 -- Database outcome overrides advisory model intent, including post-dispatch escalation.
 if r->>'iceStatus' in ('completed','blocked') then a:='defer'; reason:='guardrail_denial';
 elsif r->>'iceStatus'='human_follow_up' then
  if r->>'nextAction'='human_follow_up' and r->>'requiresHumanReview'='true' then a:='human_review'; reason:='persisted_handover';
  else a:='defer'; reason:='guardrail_denial'; end if;
 elsif (p_sales_action,p_sales_reason) in (
 ('clarify','model_fallback'),('clarify','unproductive_input'),
 ('summarize','summary_requested'),('answer_inquiry','customer_question'),
 ('recommend_solution','recommendation_requested'),('review_requirements','constraints_recorded'),
 ('continue_qualification','constraints_incomplete'),('discover_requirements','intent_unmapped')
 ) then a:=p_sales_action; reason:=p_sales_reason;
 else a:='discover_requirements'; reason:='intent_unmapped'; end if;
 -- Derive qualification from committed state, never from rejected model extraction.
 select coalesce(length(trim(st.budget))>0,false),coalesce(length(trim(st.timeline))>0,false)
 into budget_known,timeline_known
 from public.lead_state st join public.leads l on l.id=st.lead_id
 where l.id=(r->>'leadId')::uuid and l.business_id=t.business_id;
 qualification:=case when budget_known and timeline_known then 'constraints_recorded' when budget_known or timeline_known then 'partial' else 'unknown' end;
 readiness:='undetermined';
 readiness_reason:='no_explicit_readiness_signal';
 if r->>'iceStatus' is distinct from 'active' or p_productive is distinct from true or p_fallback is distinct from false or p_requires_human_review is true or p_denial_reason is not null then
  readiness_reason:='turn_not_eligible';
 elsif (trim(p_message) ~* $interest$^(i am|i'm|we are|we're) ready to (proceed|move forward|purchase|buy)[.!]?$$interest$)
    or (trim(p_message) ~* $interest$^(i|we) (want|would like) to (proceed|move forward)[.!]?$$interest$) then
  readiness:='expressed_interest'; readiness_reason:='explicit_proceed_interest';
 end if;
 r:=r||jsonb_build_object('salesDecision',jsonb_build_object('action',a,'reason',reason),'customerReadiness',jsonb_build_object('qualification',qualification,'readiness',readiness,'reason',readiness_reason));
 update public.conversation_turns set result=r where id=t.id and business_id=t.business_id and status='completed';
 return r;
end $function$;
revoke all on function public.complete_guarded_ice_turn_with_sales_decision(uuid,text,text,text,text,integer,integer,integer,text,boolean,boolean,boolean,text,text,text) from public,anon,authenticated;
grant execute on function public.complete_guarded_ice_turn_with_sales_decision(uuid,text,text,text,text,integer,integer,integer,text,boolean,boolean,boolean,text,text,text) to service_role;

-- Draft only. No raw turn results, message content or session secrets exposed.
create or replace function public.list_sales_decision_monitoring(p_business_id uuid)
returns table(session_id uuid,lead_id uuid,sales_action text,sales_reason text,qualification text,readiness text,readiness_reason text,recorded_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=auth.uid() and m.role in ('owner','admin')) then
  raise exception 'Access denied' using errcode='42501';
 end if;
 return query
 select s.id,s.lead_id,t.result#>>'{salesDecision,action}',t.result#>>'{salesDecision,reason}',
 t.result#>>'{customerReadiness,qualification}',t.result#>>'{customerReadiness,readiness}',t.result#>>'{customerReadiness,reason}',t.created_at
 from public.website_chat_sessions s
 cross join lateral (
  select ct.result,ct.created_at from public.conversation_turns ct
  where ct.business_id=s.business_id and ct.session_id=s.id and ct.status='completed'
  order by ct.created_at desc,ct.id desc limit 1
 ) t
 where s.business_id=p_business_id and s.lead_id is not null and t.result ? 'salesDecision'
 order by t.created_at desc,s.id limit 100;
end $$;
revoke all on function public.list_sales_decision_monitoring(uuid) from public,anon,authenticated;
grant execute on function public.list_sales_decision_monitoring(uuid) to authenticated;
