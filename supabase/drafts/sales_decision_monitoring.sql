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
