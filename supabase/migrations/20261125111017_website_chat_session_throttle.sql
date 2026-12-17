create or replace function public.website_chat_start(p_widget_id uuid,p_token_hash text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_business uuid; v_session uuid;
begin
 if auth.role()<>'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid session token'; end if;
 select business_id into v_business from public.website_chat_widgets where id=p_widget_id and enabled=true;
 if v_business is null then raise exception 'Widget unavailable' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtext(p_widget_id::text));
 if (select count(*) from public.website_chat_sessions where widget_id=p_widget_id and created_at>now()-interval '1 minute')>=20 then
  raise exception 'Chat temporarily busy' using errcode='22023';
 end if;
 insert into public.website_chat_sessions(widget_id,business_id,token_hash,expires_at)
 values(p_widget_id,v_business,p_token_hash,now()+interval '24 hours') returning id into v_session;
 return v_session;
end $$;
revoke all on function public.website_chat_start(uuid,text) from public,anon,authenticated;
grant execute on function public.website_chat_start(uuid,text) to service_role;