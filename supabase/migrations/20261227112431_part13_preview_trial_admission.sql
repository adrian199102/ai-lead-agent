-- Draft only: scoped ICE dispatch; no policy seed or activation.
begin;
create function public.reserve_preview_trial_ice_model_attempt(p_lease_id uuid,p_tokens integer,p_qa_business_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b uuid;
begin
 if p_qa_business_id is null then raise exception 'Trial admission unavailable' using errcode='P0001'; end if;
 -- Scope is derived from the authoritative processing lease, not the widget request.
 select business_id into strict b from public.conversation_turns where lease_id=p_lease_id and status='processing';
 if b is null then raise exception 'Trial admission unavailable' using errcode='P0001'; end if;
 if b=p_qa_business_id then
   return public.reserve_trial_ice_model_attempt(p_lease_id,p_tokens);
 end if;
 return public.reserve_ice_model_attempt(p_lease_id,p_tokens);
end $$;
revoke all on function public.reserve_preview_trial_ice_model_attempt(uuid,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.reserve_preview_trial_ice_model_attempt(uuid,integer,uuid) to service_role;
commit;
