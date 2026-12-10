create table if not exists public.business_invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  invited_user_id uuid not null references auth.users(id) on delete cascade,
  invited_by uuid not null references auth.users(id),
  role text not null check (role in ('admin','agent','viewer')),
  status text not null default 'pending' check (status in ('pending','accepted','revoked')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (business_id, invited_user_id)
);
alter table public.business_invitations enable row level security;
revoke all on public.business_invitations from anon, authenticated;
grant select on public.business_invitations to authenticated;
create policy invitations_select on public.business_invitations for select to authenticated
using (invited_user_id = (select auth.uid()) or exists (
 select 1 from public.business_memberships m
 where m.business_id=business_invitations.business_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin')
));
create or replace function public.invite_workspace_member(p_business_id uuid,p_email text,p_role text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := (select auth.uid()); v_actor_role text; v_target uuid; v_invitation uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select role into v_actor_role from public.business_memberships where business_id=p_business_id and user_id=v_actor;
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
end $$;
create or replace function public.accept_workspace_invitation(p_invitation_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := (select auth.uid()); v_inv public.business_invitations%rowtype;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into v_inv from public.business_invitations where id=p_invitation_id for update;
 if not found or v_inv.invited_user_id<>v_actor or v_inv.status<>'pending' then
   raise exception 'Invitation unavailable' using errcode='42501';
 end if;
 insert into public.business_memberships(business_id,user_id,role)
 values(v_inv.business_id,v_actor,v_inv.role) on conflict(business_id,user_id) do nothing;
 update public.business_invitations set status='accepted',accepted_at=now() where id=p_invitation_id;
 return v_inv.business_id;
end $$;
revoke execute on function public.invite_workspace_member(uuid,text,text) from public,anon;
revoke execute on function public.accept_workspace_invitation(uuid) from public,anon;
grant execute on function public.invite_workspace_member(uuid,text,text) to authenticated;
grant execute on function public.accept_workspace_invitation(uuid) to authenticated;