CREATE OR REPLACE FUNCTION public.remove_workspace_member(p_business_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := (select auth.uid()); v_actor_role text; v_target_role text;
begin
 if v_actor is null or v_actor=p_user_id then raise exception 'Forbidden' using errcode='42501'; end if;
 perform 1 from public.business_memberships where business_id=p_business_id and user_id in (v_actor,p_user_id) order by user_id for update;
 select role into v_actor_role from public.business_memberships where business_id=p_business_id and user_id=v_actor;
 select role into v_target_role from public.business_memberships where business_id=p_business_id and user_id=p_user_id;
 if v_actor is null or v_actor=p_user_id or v_actor_role is null or v_actor_role not in ('owner','admin') or v_target_role is null or v_target_role='owner' or (v_actor_role='admin' and v_target_role='admin') then raise exception 'Forbidden' using errcode='42501'; end if;
 delete from public.business_memberships where business_id=p_business_id and user_id=p_user_id;
end $function$;

CREATE OR REPLACE FUNCTION public.update_workspace_member_role(p_business_id uuid, p_user_id uuid, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := (select auth.uid()); v_actor_role text; v_target_role text;
begin
 if v_actor is null or v_actor=p_user_id then raise exception 'Forbidden' using errcode='42501'; end if;
 perform 1 from public.business_memberships where business_id=p_business_id and user_id in (v_actor,p_user_id) order by user_id for update;
 select role into v_actor_role from public.business_memberships where business_id=p_business_id and user_id=v_actor;
 select role into v_target_role from public.business_memberships where business_id=p_business_id and user_id=p_user_id;
 if v_actor is null or v_actor=p_user_id or v_actor_role is null or v_actor_role not in ('owner','admin') or v_target_role is null or v_target_role='owner' then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_role not in ('admin','agent','viewer') or (v_actor_role='admin' and (v_target_role='admin' or p_role='admin')) then raise exception 'Role not permitted' using errcode='42501'; end if;
 update public.business_memberships set role=p_role where business_id=p_business_id and user_id=p_user_id;
end $function$;