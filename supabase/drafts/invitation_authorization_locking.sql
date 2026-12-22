CREATE OR REPLACE FUNCTION public.invite_workspace_member(p_business_id uuid, p_email text, p_role text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := (select auth.uid()); v_actor_role text; v_target uuid; v_invitation uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select role into v_actor_role from public.business_memberships where business_id=p_business_id and user_id=v_actor for update;
 if v_actor_role not in ('owner','admin') or v_actor_role is null then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_role not in ('admin','agent','viewer') or (p_role='admin' and v_actor_role<>'owner') then
   raise exception 'Role not permitted' using errcode='42501';
 end if;
 if p_email is null or length(btrim(p_email))>320 then raise exception 'Invalid email' using errcode='22023'; end if;
 select id into v_target from auth.users where lower(email)=lower(btrim(p_email)) and email_confirmed_at is not null;
 if v_target is null then raise exception 'Account not available for invitation' using errcode='22023'; end if;
 if exists(select 1 from public.business_memberships where business_id=p_business_id and user_id=v_target) then
   raise exception 'Already a workspace member' using errcode='23505';
 end if;
 insert into public.business_invitations(business_id,invited_user_id,invited_by,role)
 values(p_business_id,v_target,v_actor,p_role)
 on conflict(business_id,invited_user_id) do update set
 role=excluded.role,invited_by=excluded.invited_by,status='pending',accepted_at=null,created_at=now()
 returning id into v_invitation;
 return v_invitation;
end $function$;