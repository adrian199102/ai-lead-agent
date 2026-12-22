-- Defense in depth: trigger-only function is not a client RPC.
revoke execute on function public.website_chat_copy_contact() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.remove_workspace_member(p_business_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := (select auth.uid()); v_actor_role text; v_target_role text;
begin
 select role into v_actor_role from public.business_memberships where business_id=p_business_id and user_id=v_actor;
 select role into v_target_role from public.business_memberships where business_id=p_business_id and user_id=p_user_id for update;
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
 select role into v_actor_role from public.business_memberships where business_id=p_business_id and user_id=v_actor;
 select role into v_target_role from public.business_memberships where business_id=p_business_id and user_id=p_user_id for update;
 if v_actor is null or v_actor=p_user_id or v_actor_role is null or v_actor_role not in ('owner','admin') or v_target_role is null or v_target_role='owner' then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_role not in ('admin','agent','viewer') or (v_actor_role='admin' and (v_target_role='admin' or p_role='admin')) then raise exception 'Role not permitted' using errcode='42501'; end if;
 update public.business_memberships set role=p_role where business_id=p_business_id and user_id=p_user_id;
end $function$;
