-- Disposable CI only.
begin;
insert into auth.users(id,email,email_confirmed_at) values ('a0000000-0000-0000-0000-000000000001','a@example.invalid',now()),('a0000000-0000-0000-0000-000000000002','b@example.invalid',now());
insert into public.businesses(id,name) values ('b0000000-0000-0000-0000-000000000001','Sandbox A'),('b0000000-0000-0000-0000-000000000002','Sandbox B');
insert into public.business_memberships(business_id,user_id,role) values ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','owner'),('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002','owner');
insert into auth.sessions(id,user_id,not_after) values ('c0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',null),('c0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002',null);
do $$
declare u uuid:='a0000000-0000-0000-0000-000000000001'; u2 uuid:='a0000000-0000-0000-0000-000000000002'; s uuid:='c0000000-0000-0000-0000-000000000001'; s2 uuid:='c0000000-0000-0000-0000-000000000002'; b uuid:='b0000000-0000-0000-0000-000000000001'; t text:='txn_'||repeat('b',26); p text:='pri_'||repeat('a',26); a uuid;
begin
 if has_function_privilege('anon','public.lookup_sandbox_checkout_resume(uuid,uuid,uuid)','EXECUTE') or has_function_privilege('authenticated','public.lookup_sandbox_checkout_resume(uuid,uuid,uuid)','EXECUTE') or not has_function_privilege('service_role','public.lookup_sandbox_checkout_resume(uuid,uuid,uuid)','EXECUTE') then raise exception 'Wrong grants'; end if;
 a:=(public.begin_sandbox_checkout(b,u,s,p)->>'id')::uuid;
 if public.lookup_sandbox_checkout_resume(b,u,s) is not null then raise exception 'Unbound attempt returned'; end if;
 if not public.bind_sandbox_checkout(a,t,u,s) then raise exception 'Bind failed'; end if;
 if public.lookup_sandbox_checkout_resume(b,u,s)->>'transaction_id' is distinct from t then raise exception 'Resume missing'; end if;
 if public.lookup_sandbox_checkout_resume(b,u2,s2) is not null or public.lookup_sandbox_checkout_resume(b,u,s2) is not null or public.lookup_sandbox_checkout_resume('b0000000-0000-0000-0000-000000000002',u,s) is not null then raise exception 'Foreign lookup'; end if;
 perform public.record_sandbox_billing_simulation_event('ntfsimevt_'||repeat('g',26),'transaction.completed',now(),t);
 if public.lookup_sandbox_checkout_resume(b,u,s)->>'transaction_id' is distinct from t then raise exception 'Simulation affected lookup'; end if;
 update auth.sessions set not_after=now()-interval '1 second' where id=s;
 if public.lookup_sandbox_checkout_resume(b,u,s) is not null then raise exception 'Expired session'; end if;
 update auth.sessions set not_after=null where id=s;
 perform public.record_sandbox_billing_event('evt_'||repeat('c',26),'transaction.completed',now(),t);
 if public.lookup_sandbox_checkout_resume(b,u,s) is not null then raise exception 'Completed checkout returned'; end if;
 if (select count(*) from private.billing_sandbox_checkout_attempts)<>1 or (select count(*) from private.billing_trial_entitlements)<>0 then raise exception 'Unexpected state mutation'; end if;
end $$;
rollback;
