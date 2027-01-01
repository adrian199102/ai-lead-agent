CREATE OR REPLACE FUNCTION public.manage_human_follow_up(p_business_id uuid, p_lead_id uuid, p_action text, p_question text DEFAULT NULL::text, p_response text DEFAULT NULL::text, p_assigned_to uuid DEFAULT NULL::uuid, p_due_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(follow_up_id uuid, follow_up_status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid;v_role text;v_a record;v_f public.human_follow_ups%rowtype;v_question text;v_response text;
begin
 v_actor:=(select auth.uid());
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select role into v_role from public.business_memberships where business_id=p_business_id and user_id=v_actor for update;
 if v_role not in ('owner','admin') or v_role is null then raise exception 'Owner or admin required' using errcode='42501'; end if;
 if p_action not in ('assign','update','resolve','reopen') or p_action is null then raise exception 'Invalid action' using errcode='22023'; end if;
 if length(coalesce(p_question,''))>2000 or length(coalesce(p_response,''))>4000 then raise exception 'Text too long' using errcode='22023'; end if;
 if p_due_at is not null and p_due_at < now() and p_action in ('assign','update','reopen') then raise exception 'Due date must be future' using errcode='22023'; end if;
 perform 1 from public.leads where id=p_lead_id and business_id=p_business_id for update;
 if not found then raise exception 'Lead not found' using errcode='P0002'; end if;
 select * into v_a from public.qualification_assessments where lead_id=p_lead_id and business_id=p_business_id and policy_version=1 for update;
 if not found then raise exception 'Assessment not found' using errcode='P0002'; end if;
 if v_a.qualification_decision <> 'pending' then raise exception 'Final decision cannot be changed' using errcode='23505'; end if;
 if p_assigned_to is not null and not exists(select 1 from public.business_memberships where business_id=p_business_id and user_id=p_assigned_to and role in ('owner','admin','agent')) then raise exception 'Assignee must be workspace owner, admin, or agent' using errcode='22023'; end if;
 select * into v_f from public.human_follow_ups where lead_id=p_lead_id and business_id=p_business_id for update;
 if p_action='assign' then
   if v_a.next_action <> 'human_follow_up' then raise exception 'Lead is not awaiting human follow-up' using errcode='22023'; end if;
   if v_f.id is not null then raise exception 'Follow-up already exists' using errcode='23505'; end if;
   v_question:=nullif(btrim(coalesce(p_question,'')),'');
   if v_question is null then
     select note into v_question from public.qualification_review_events where lead_id=p_lead_id and business_id=p_business_id and action='request_info' order by created_at desc limit 1;
   end if;
   if v_question is null then raise exception 'Question required' using errcode='22023'; end if;
   insert into public.human_follow_ups(business_id,lead_id,assigned_to,question,due_at,created_by)
    values(p_business_id,p_lead_id,coalesce(p_assigned_to,v_actor),v_question,p_due_at,v_actor) returning * into v_f;
 elsif v_f.id is null then raise exception 'Follow-up not found' using errcode='P0002';
 elsif p_action='update' then
   if v_f.status <> 'open' then raise exception 'Follow-up already resolved' using errcode='23505'; end if;
   update public.human_follow_ups set
    question=coalesce(nullif(btrim(p_question),''),question),
    assigned_to=coalesce(p_assigned_to,assigned_to),
    due_at=coalesce(p_due_at,due_at),
    response=coalesce(nullif(btrim(p_response),''),response),
    updated_at=now() where id=v_f.id returning * into v_f;
 elsif p_action='resolve' then
   if v_f.status <> 'open' then raise exception 'Follow-up already resolved' using errcode='23505'; end if;
   v_response:=coalesce(nullif(btrim(coalesce(p_response,'')),''),nullif(btrim(coalesce(v_f.response,'')),''));
   if v_response is null then raise exception 'Response required' using errcode='22023'; end if;
   update public.human_follow_ups set status='resolved',response=v_response,resolved_by=v_actor,resolved_at=now(),updated_at=now()
    where id=v_f.id returning * into v_f;
   update public.qualification_assessments set next_action='review_qualification'
    where lead_id=p_lead_id and business_id=p_business_id and policy_version=1;
   update public.leads set stage='review' where id=p_lead_id and business_id=p_business_id;
 elsif p_action='reopen' then
   if v_f.status <> 'resolved' or v_a.next_action <> 'review_qualification' then raise exception 'Cannot reopen follow-up' using errcode='22023'; end if;
   update public.human_follow_ups set status='open',resolved_by=null,resolved_at=null,updated_at=now() where id=v_f.id returning * into v_f;
   update public.qualification_assessments set next_action='human_follow_up' where lead_id=p_lead_id and business_id=p_business_id and policy_version=1;
   update public.leads set stage='needs_info' where id=p_lead_id and business_id=p_business_id;
 end if;
 insert into public.human_follow_up_events(follow_up_id,business_id,lead_id,actor_id,action,note)
 values(v_f.id,p_business_id,p_lead_id,v_actor,p_action,case when p_action='resolve' then v_f.response else v_f.question end);
 return query select v_f.id,v_f.status;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_business_knowledge(p_business_id uuid, p_id uuid, p_category text, p_title text, p_content text, p_active boolean)
 RETURNS business_knowledge
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.business_knowledge;
begin
 perform 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=auth.uid() and m.role in ('owner','admin') for update;
 if auth.uid() is null or not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_category is null or p_category not in ('service','product','pricing','faq','policy') or p_title is null or length(trim(p_title)) not between 1 and 100 or p_content is null or length(trim(p_content)) not between 1 and 380 or p_active is null then raise exception 'Invalid knowledge' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_business_id::text, 58291));
 if p_id is not null then
 select * into v from public.business_knowledge where id=p_id and business_id=p_business_id for update;
 if not found then raise exception 'Knowledge unavailable' using errcode='42501'; end if;
 end if;
 if p_active and (select count(*) from public.business_knowledge k where k.business_id=p_business_id and k.is_active and k.id is distinct from p_id)>=10 then raise exception 'Active knowledge limit reached' using errcode='22023'; end if;
 if p_id is null then
 insert into public.business_knowledge(business_id,category,title,content,is_active) values(p_business_id,p_category,trim(p_title),trim(p_content),p_active) returning * into v;
 else
 update public.business_knowledge set category=p_category,title=trim(p_title),content=trim(p_content),is_active=p_active,updated_at=now() where id=p_id and business_id=p_business_id returning * into v;
 end if;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION public.set_business_currency(p_business_id uuid, p_currency_code text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := (select auth.uid()); v_code text:=upper(btrim(coalesce(p_currency_code,'')));
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 perform 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=v_actor and m.role in ('owner','admin') for update;
 if not found
 then raise exception 'Only workspace owners and admins may change currency' using errcode='42501'; end if;
 if v_code not in ('USD','EUR','GBP','PHP','SGD','AUD','CAD','JPY','INR') then raise exception 'Unsupported currency' using errcode='22023'; end if;
 insert into public.business_currency_settings(business_id,currency_code,updated_at,updated_by)
 values(p_business_id,v_code,now(),v_actor)
 on conflict(business_id) do update set currency_code=excluded.currency_code,updated_at=now(),updated_by=v_actor;
 return v_code;
end $function$;

CREATE OR REPLACE FUNCTION public.set_business_qualification_rules(p_business_id uuid, p_required_fields text[])
 RETURNS business_qualification_rules
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_role text; v_result public.business_qualification_rules;
begin
 if (select auth.uid()) is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select m.role into v_role from public.business_memberships m
 where m.business_id=p_business_id and m.user_id=(select auth.uid()) for update;
 if v_role is distinct from 'owner' and v_role is distinct from 'admin' then
   raise exception 'Not authorized to update qualification rules' using errcode='42501';
 end if;
 if p_required_fields is null or p_required_fields not in (
 array['budget']::text[],array['timeline']::text[],array['budget','timeline']::text[],array['timeline','budget']::text[]
 ) then raise exception 'Invalid required fields' using errcode='22023'; end if;
 insert into public.business_qualification_rules(business_id,required_fields,updated_at)
 values(p_business_id,p_required_fields,now())
 on conflict (business_id) do update set required_fields=excluded.required_fields,updated_at=excluded.updated_at
 returning * into v_result;
 return v_result;
end $function$;

CREATE OR REPLACE FUNCTION public.submit_qualification_review(p_business_id uuid, p_lead_id uuid, p_action text, p_note text DEFAULT NULL::text)
 RETURNS TABLE(decision text, next_action text, audit_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_role text;v_assessment record;v_id uuid;v_next text;v_decision text;
begin
 if (select auth.uid()) is null then raise exception 'Unauthenticated' using errcode='28000'; end if;
 select bm.role into v_role from public.business_memberships bm
  where bm.business_id=p_business_id and bm.user_id=(select auth.uid()) for update;
 if v_role is null or v_role not in ('owner','admin') then raise exception 'Review requires owner or admin' using errcode='42501'; end if;
 if p_action not in ('approve','reject','request_info') or p_action is null then
  raise exception 'Invalid review action' using errcode='22023'; end if;
 if length(coalesce(p_note,''))>2000 then raise exception 'Note too long' using errcode='22023'; end if;
 if p_action in ('reject','request_info') and nullif(btrim(coalesce(p_note,'')),'') is null then
  raise exception 'Reason required' using errcode='22023'; end if;
 perform 1 from public.leads l where l.id=p_lead_id and l.business_id=p_business_id for update;
 if not found then raise exception 'Lead not found' using errcode='P0002'; end if;
 select a.qualification_decision,a.completeness_score,a.missing_fields into v_assessment
  from public.qualification_assessments a
  where a.business_id=p_business_id and a.lead_id=p_lead_id and a.policy_version=1 for update;
 if not found then raise exception 'Assessment not found' using errcode='P0002'; end if;
 if v_assessment.qualification_decision <> 'pending' then
  raise exception 'Lead has already been reviewed' using errcode='23505'; end if;
 if p_action='approve' and (v_assessment.completeness_score<>100 or cardinality(v_assessment.missing_fields)<>0) then
  raise exception 'Cannot approve an incomplete lead' using errcode='22023'; end if;
 v_decision:=case p_action when 'approve' then 'qualified' when 'reject' then 'disqualified' else 'pending' end;
 v_next:=case p_action when 'approve' then 'complete' when 'reject' then 'complete' else 'human_follow_up' end;
 update public.qualification_assessments a set qualification_decision=v_decision,next_action=v_next
  where a.business_id=p_business_id and a.lead_id=p_lead_id and a.policy_version=1;
 update public.leads set stage=case p_action when 'approve' then 'qualified' when 'reject' then 'disqualified' else 'needs_info' end
  where business_id=p_business_id and id=p_lead_id;
 insert into public.qualification_review_events(business_id,lead_id,reviewer_id,action,note)
  values(p_business_id,p_lead_id,(select auth.uid()),p_action,nullif(btrim(coalesce(p_note,'')),''))
  returning id into v_id;
 return query select v_decision,v_next,v_id;
end;
$function$;
