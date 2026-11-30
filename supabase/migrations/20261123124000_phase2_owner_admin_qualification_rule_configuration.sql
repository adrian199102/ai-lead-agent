create function public.set_business_qualification_rules(p_business_id uuid,p_required_fields text[])
returns public.business_qualification_rules language plpgsql security definer set search_path='' as $$
declare v_role text; v_result public.business_qualification_rules;
begin
 if (select auth.uid()) is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select m.role into v_role from public.business_memberships m
 where m.business_id=p_business_id and m.user_id=(select auth.uid());
 if v_role is distinct from 'owner' and v_role is distinct from 'admin' then
   raise exception 'Not authorized to update qualification rules' using errcode='42501';
 end if;
 if p_required_fields is null or p_required_fields not in (
 array['budget']::text[],array['timeline']::text[],array['budget','timeline']::text[],array['timeline','budget']::text[]
 ) then raise exception 'Invalid required fields' using errcode='22023'; end if;
 insert into public.business_qualification_rules(business_id,required_fields,updated_at)
 values(p_business_id,p_required_fields,now())
 on conflict (business_id) do update set required_fields=excluded.required_fields,updated_at=excluded.updated_at
 returning * into v_result;
 return v_result;
end $$;
revoke all on function public.set_business_qualification_rules(uuid,text[]) from public,anon;
grant execute on function public.set_business_qualification_rules(uuid,text[]) to authenticated;