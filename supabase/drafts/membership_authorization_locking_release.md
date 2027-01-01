## PRD-SEC-004 release candidate
Validated commit: 4eae9caa0905a0b6e2b5778f0a230fd35855a8ce
SQL blob: 40011a54018b9f35ad0cb640ee34a6e111a405e2
Path: supabase/drafts/membership_authorization_locking.sql
CI run: 49257980428 (all four workflows passed; role update/removal rejection confirmed).
Approval required before hosted apply. Verify hosted definitions and grants against original before applying exact candidate atomically. Postcheck function definitions, grants, sequential rollback-only role tests, counts and advisor. Concurrent tests remain disposable CI only. No production activation. Rollback restores known vulnerable definitions; only with separate authorization if operationally necessary, retain release hold. Original definitions to verify against hosted before use:
```sql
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
```
