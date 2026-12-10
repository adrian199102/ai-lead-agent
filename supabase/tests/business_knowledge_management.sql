-- Run after the business knowledge management migration on a test database.
-- All fixture writes are rolled back.
begin;
do $$
declare a record; b record; ba uuid; bb uuid; ua uuid:=gen_random_uuid(); ub uuid:=gen_random_uuid(); uv uuid:=gen_random_uuid(); ug uuid:=gen_random_uuid(); ud uuid:=gen_random_uuid(); r uuid; k public.business_knowledge; i integer; w uuid; h text; lease uuid; facts jsonb;
begin
 insert into public.businesses(name) values('BKL isolated A') returning id into ba;
 -- Explicit records avoid relying on unrelated test fixtures.
 insert into public.businesses(name) values('BKL isolated B') returning id into bb;
 insert into auth.users(id,email,email_confirmed_at) values(ua,ua::text||'@example.invalid',now()),(ub,ub::text||'@example.invalid',now());
 insert into public.business_memberships(business_id,user_id,role) values(ba,ua,'owner'),(bb,ub,'owner');
 insert into auth.users(id,email,email_confirmed_at) values(uv,uv::text||'@example.invalid',now()),(ug,ug::text||'@example.invalid',now()),(ud,ud::text||'@example.invalid',now());
 insert into public.business_memberships(business_id,user_id,role) values(ba,uv,'viewer'),(ba,ug,'agent'),(ba,ud,'admin');
 select ba as business_id,ua as user_id into a;
 select bb as business_id,ub as user_id into b;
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
 begin
 perform public.save_business_knowledge(ba,null,'faq',repeat('x',101),'QA',false);
 raise exception 'BKL-008 title failed';
 exception when invalid_parameter_value then null; end;
 begin
 perform public.save_business_knowledge(ba,null,'faq','QA',repeat('x',381),false);
 raise exception 'BKL-008 content failed';
 exception when invalid_parameter_value then null; end;
 begin
 perform public.save_business_knowledge(ba,null,'faq',' ','QA',false);
 raise exception 'BKL-008 blank title failed';
 exception when invalid_parameter_value then null; end;
 begin
 perform public.save_business_knowledge(ba,null,'faq','QA',' ',false);
 raise exception 'BKL-008 blank content failed';
 exception when invalid_parameter_value then null; end;
 foreach r in array array[uv,ug] loop
 perform set_config('request.jwt.claim.sub',r::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',r,'role','authenticated')::text,true);
 if not exists(select 1 from public.list_business_knowledge(ba) x where x.id=k.id) then raise exception 'BKL-005 read failed'; end if;
 begin
 perform public.save_business_knowledge(ba,null,'faq','QA','QA',false);
 raise exception 'BKL-005 create failed';
 exception when insufficient_privilege then null; end;
 begin
 perform public.save_business_knowledge(ba,k.id,'faq','QA','QA',true);
 raise exception 'BKL-005 update failed';
 exception when insufficient_privilege then null; end;
 end loop;
 perform set_config('request.jwt.claim.sub',ud::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',ud,'role','authenticated')::text,true);
 if (public.save_business_knowledge(ba,null,'faq','Admin fixture','QA',false)).title <> 'Admin fixture' then raise exception 'BKL-015 failed'; end if;
 perform set_config('request.jwt.claim.sub',ua::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',ua,'role','authenticated')::text,true);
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
 insert into public.business_knowledge(business_id,category,title,content,is_active) values(bb,'faq','Foreign fact','Must not leak',true);
 insert into public.website_chat_widgets(business_id,enabled) values(ba,true) returning id into w;
 h:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into public.website_chat_sessions(widget_id,business_id,token_hash,expires_at,preferred_contact_method,contact_detail,contact_consent,contact_consented_at) values(w,ba,h,now()+interval '10 minutes','email','bkl-context@example.invalid',true,now());
 lease:=(public.reserve_conversation_turn(w,h,'bkl-context-001','QA')->>'id')::uuid;
 facts:=public.get_conversation_context(lease)->'knowledge';
 if facts is null or jsonb_array_length(facts)<>10 then raise exception 'BKL-004 active count failed: %',facts; end if;
 if exists(select 1 from jsonb_array_elements_text(facts) x(value) where x.value not like 'QA %: QA fact') then raise exception 'BKL-004 inactive or foreign knowledge leaked: %',facts; end if;
 raise notice 'BKL-004 passed';
 raise notice 'BKL-001/002/003/005/006/007/008/013/015 passed';
end $$;
rollback;
