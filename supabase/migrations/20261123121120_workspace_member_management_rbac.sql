create or replace function public.list_workspace_members(p_business_id uuid)
returns table(user_id uuid, email text, role text)
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid := (select auth.uid());
begin
 if v_actor is null or not exists(select 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=v_actor) then
  raise exception 'Forbidden' using errcode='42501';
 end if;
 return query select m.user_id,u.email::text,m.role from public.business_memberships m join auth.users u on u.id=m.user_id where m.business_id=p_business_id order by case m.role when 'owner' then 0 when 'admin' then 1 when 'agent' then 2 else 3 end,u.email;
end $$;
create or replace function public.update_workspace_member_role(p_business_id uuid,p_user_id uuid,p_role text)
returns void language plpgsql security definer set search_path=''
as $$
declare v_actor uuid := (select auth.uid()); v_actor_role text; v_target_role text;
begin
 select role into v_actor_role from public.business_memberships where business_id=p_business_id and user_id=v_actor;
 select role into v_target_role from public.business_memberships where business_id=p_business_id and user_id=p_user_id for update;
 if v_actor is null or v_actor=p_user_id or v_actor_role not in ('owner','admin') or v_target_role is null or v_target_role='owner' then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_role not in ('admin','agent','viewer') or (v_actor_role='admin' and (v_target_role='admin' or p_role='admin')) then raise exception 'Role not permitted' using errcode='42501'; end if;
 update public.business_memberships set role=p_role where business_id=p_business_id and user_id=p_user_id;
end $$;
create or replace function public.remove_workspace_member(p_business_id uuid,p_user_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_actor uuid := (select auth.uid()); v_actor_role text; v_target_role text;
begin
 select role into v_actor_role from public.business_memberships where business_id=p_business_id and user_id=v_actor;
 select role into v_target_role from public.business_memberships where business_id=p_business_id and user_id=p_user_id for update;
 if v_actor is null or v_actor=p_user_id or v_actor_role not in ('owner','admin') or v_target_role is null or v_target_role='owner' or (v_actor_role='admin' and v_target_role='admin') then raise exception 'Forbidden' using errcode='42501'; end if;
 delete from public.business_memberships where business_id=p_business_id and user_id=p_user_id;
end $$;
revoke all on function public.list_workspace_members(uuid),public.update_workspace_member_role(uuid,uuid,text),public.remove_workspace_member(uuid,uuid) from public,anon;
grant execute on function public.list_workspace_members(uuid),public.update_workspace_member_role(uuid,uuid,text),public.remove_workspace_member(uuid,uuid) to authenticated;