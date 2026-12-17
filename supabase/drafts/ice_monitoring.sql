-- Draft: authenticated workspace-scoped monitoring; no session secrets exposed.
create function public.list_ice_monitoring(p_business_id uuid) returns table(session_id uuid,lead_id uuid,ice_status text,ice_reason text,ice_attempts integer,ice_accounted_tokens bigint,ice_unproductive integer,ice_failures integer,follow_up_status text,assigned_to uuid)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=auth.uid() and m.role in ('owner','admin')) then raise exception 'Access denied' using errcode='42501'; end if;
 return query select s.id,s.lead_id,s.ice_status,s.ice_reason,s.ice_attempts,s.ice_accounted_tokens,s.ice_unproductive,s.ice_failures,f.status,f.assigned_to from public.website_chat_sessions s left join public.human_follow_ups f on f.business_id=s.business_id and f.lead_id=s.lead_id where s.business_id=p_business_id and s.lead_id is not null order by s.last_message_at desc nulls last limit 100;
end $$;
revoke all on function public.list_ice_monitoring(uuid) from public,anon,authenticated;
grant execute on function public.list_ice_monitoring(uuid) to authenticated;
