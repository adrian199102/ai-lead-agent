create or replace function public.website_chat_send(p_widget_id uuid,p_token_hash text,p_event_key text,p_message text,p_budget text default null,p_timeline text default null)
returns table(out_lead_id uuid,out_reply text,out_duplicate boolean,out_completeness integer,out_next_action text)
language plpgsql security definer set search_path='' as $$
declare s public.website_chat_sessions%rowtype; v_created record; v_result record; v_assessment record; v_hash text; v_event text; v_reply text; v_existing uuid;
begin
 if auth.role()<>'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_event_key !~ '^[a-zA-Z0-9_-]{8,100}$' or length(trim(coalesce(p_message,'')))<1 or length(p_message)>4000 then
  raise exception 'Invalid message' using errcode='22023';
 end if;
 select * into s from public.website_chat_sessions where widget_id=p_widget_id and token_hash=p_token_hash for update;
 if not found or s.expires_at<now() or not exists(select 1 from public.website_chat_widgets where id=p_widget_id and enabled=true) then
  raise exception 'Session unavailable' using errcode='42501';
 end if;
 v_hash:=encode(extensions.digest(convert_to(jsonb_build_object('message',p_message,'budget',p_budget,'timeline',p_timeline)::text,'UTF8'),'sha256'),'hex');
 v_event:='website-'||s.id::text||'-'||p_event_key;
 -- Replay of the exact first or later event is stable, and cannot be used to mutate an earlier event.
 select e.lead_id into v_existing from public.inbound_events e where e.business_id=s.business_id and e.event_key=v_event and e.payload_hash=v_hash;
 if v_existing is not null then
  select a.completeness_score,a.next_action into v_assessment from public.qualification_assessments a where a.lead_id=v_existing and a.business_id=s.business_id;
  select m.message into v_reply from public.messages m where m.lead_id=v_existing and m.business_id=s.business_id and m.direction='outbound' order by m.created_at desc limit 1;
  return query select v_existing,coalesce(v_reply,'Message received'),true,coalesce(v_assessment.completeness_score,0),coalesce(v_assessment.next_action,'ask_budget');
  return;
 end if;
 if exists(select 1 from public.inbound_events e where e.business_id=s.business_id and e.event_key=v_event) then
  raise exception 'Idempotency key conflict' using errcode='23505';
 end if;
 if s.message_count>=100 then raise exception 'Session message limit exceeded' using errcode='22023'; end if;
 if s.last_message_at is not null and s.last_message_at>now()-interval '1 second' then
  raise exception 'Please wait before sending another message' using errcode='22023';
 end if;
 if s.lead_id is null then
  select * into v_created from public.create_qualified_lead(s.business_id,v_event,v_hash,'Website visitor',null,p_message,p_budget,p_timeline);
  update public.leads set source_channel='website' where id=v_created.out_lead_id and business_id=s.business_id;
  update public.messages set channel='website',external_message_id=p_event_key where business_id=s.business_id and lead_id=v_created.out_lead_id and direction='inbound';
  update public.website_chat_sessions set lead_id=v_created.out_lead_id where id=s.id;
  s.lead_id:=v_created.out_lead_id;
  select a.completeness_score,a.next_action into v_assessment from public.qualification_assessments a where a.lead_id=s.lead_id and a.business_id=s.business_id;
  v_reply:=case v_assessment.next_action when 'ask_budget' then 'What is your estimated budget range?' when 'ask_timeline' then 'When are you planning to proceed?' else 'Thank you. Our team will review your details.' end;
  insert into public.messages(business_id,lead_id,direction,message,channel) values(s.business_id,s.lead_id,'outbound',v_reply,'website');
  update public.leads set message_count=message_count+1 where id=s.lead_id and business_id=s.business_id;
  update public.website_chat_sessions set message_count=message_count+1,last_message_at=now() where id=s.id;
  return query select s.lead_id,v_reply,false,coalesce(v_assessment.completeness_score,0),coalesce(v_assessment.next_action,'ask_budget');
 else
  select * into v_result from public.append_assess_and_reply_inbound_message(s.business_id,s.lead_id,v_event,v_hash,p_message,p_budget,p_timeline);
  update public.messages set channel='website',external_message_id=p_event_key where id=v_result.out_message_id;
  update public.messages set channel='website' where id=v_result.out_outbound_message_id;
  update public.website_chat_sessions set message_count=message_count+1,last_message_at=now() where id=s.id;
  return query select s.lead_id,v_result.out_outbound_reply,v_result.out_duplicate,v_result.out_completeness_score,v_result.out_next_action;
 end if;
end $$;
revoke all on function public.website_chat_send(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.website_chat_send(uuid,text,text,text,text,text) to service_role;