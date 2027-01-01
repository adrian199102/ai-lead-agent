-- Business knowledge management: authenticated RPCs only.
begin;
create or replace function public.list_business_knowledge(p_business_id uuid)
returns setof public.business_knowledge language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=auth.uid() and m.role in ('owner','admin','agent','viewer')) then
 raise exception 'Not authorized' using errcode='42501'; end if;
 return query select k.* from public.business_knowledge k where k.business_id=p_business_id order by k.updated_at desc,k.id;
end $$;
create or replace function public.save_business_knowledge(p_business_id uuid,p_id uuid,p_category text,p_title text,p_content text,p_active boolean)
returns public.business_knowledge language plpgsql security definer set search_path='' as $$
declare v public.business_knowledge;
begin
 if auth.uid() is null or not exists(select 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=auth.uid() and m.role in ('owner','admin')) then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_category is null or p_category not in ('service','product','pricing','faq','policy') or p_title is null or length(trim(p_title)) not between 1 and 100 or p_content is null or length(trim(p_content)) not between 1 and 380 or p_active is null then raise exception 'Invalid knowledge' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_business_id::text, 58291));
 if p_id is not null then
 select * into v from public.business_knowledge where id=p_id and business_id=p_business_id for update;
 if not found then raise exception 'Knowledge unavailable' using errcode='42501'; end if;
 end if;
 if p_active and (select count(*) from public.business_knowledge k where k.business_id=p_business_id and k.is_active and k.id is distinct from p_id)>=10 then raise exception 'Active knowledge limit reached' using errcode='22023'; end if;
 if p_id is null then
 insert into public.business_knowledge(business_id,category,title,content,is_active) values(p_business_id,p_category,trim(p_title),trim(p_content),p_active) returning * into v;
 else
 update public.business_knowledge set category=p_category,title=trim(p_title),content=trim(p_content),is_active=p_active,updated_at=now() where id=p_id and business_id=p_business_id returning * into v;
 end if;
 return v;
end $$;
revoke all on function public.list_business_knowledge(uuid) from public,anon,authenticated;
revoke all on function public.save_business_knowledge(uuid,uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.list_business_knowledge(uuid) to authenticated;
grant execute on function public.save_business_knowledge(uuid,uuid,text,text,text,boolean) to authenticated;
commit;
