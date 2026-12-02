-- Run after the business knowledge management migration on a test database.
-- All fixture writes are rolled back.
begin;
do $$
declare a record; b record; k public.business_knowledge; i integer;
begin
 select business_id,user_id into a from public.business_memberships where role='owner' limit 1;
 select business_id,user_id into b from public.business_memberships where role='owner' and business_id<>a.business_id and user_id<>a.user_id and not exists(select 1 from public.business_memberships m where m.business_id=a.business_id and m.user_id=business_memberships.user_id) limit 1;
 if a.user_id is null or b.user_id is null then raise exception 'Test requires two isolated owner fixtures'; end if;
 if exists(select 1 from public.business_knowledge where business_id=a.business_id and is_active) then raise exception 'Test requires empty active knowledge fixture'; end if;
 if has_function_privilege('anon','public.list_business_knowledge(uuid)','EXECUTE') or has_function_privilege('anon','public.save_business_knowledge(uuid,uuid,text,text,text,boolean)','EXECUTE') then raise exception 'BKL-007 failed'; end if;
 perform set_config('request.jwt.claim.sub',a.user_id::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',a.user_id,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 k:=public.save_business_knowledge(a.business_id,null,'faq','QA fixture','Approved test fact',true);
 if not k.is_active then raise exception 'BKL-001 failed'; end if;
 k:=public.save_business_knowledge(a.business_id,k.id,'faq','Updated fixture','Updated fact',false);
 if k.is_active or k.title<>'Updated fixture' then raise exception 'BKL-002/003 failed'; end if;
 if not exists(select 1 from public.list_business_knowledge(a.business_id) x where x.id=k.id) then raise exception 'List failed'; end if;
 begin
 perform public.save_business_knowledge(a.business_id,null,'invalid','QA','QA',false);
 raise exception 'BKL-008 failed';
 exception when invalid_parameter_value then null; end;
 for i in 1..10 loop
 perform public.save_business_knowledge(a.business_id,null,'faq','QA '||i,'QA fact',true);
 end loop;
 begin
 perform public.save_business_knowledge(a.business_id,k.id,'faq','QA','QA',true);
 raise exception 'BKL-013 failed';
 exception when invalid_parameter_value then null; end;
 perform set_config('request.jwt.claim.sub',b.user_id::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',b.user_id,'role','authenticated')::text,true);
 begin
 perform public.list_business_knowledge(a.business_id);
 raise exception 'BKL-006 read failed';
 exception when insufficient_privilege then null; end;
 begin
 perform public.save_business_knowledge(b.business_id,k.id,'faq','QA','QA',false);
 raise exception 'BKL-006 write failed';
 exception when insufficient_privilege then null; end;
 execute 'reset role';
 raise notice 'BKL-001/002/003/006/007/008/013 passed';
end $$;
rollback;
