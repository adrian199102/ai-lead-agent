-- Disposable portal authorization rehearsal; no live provider or entitlement mutation.
begin;
insert into auth.users(id,email,email_confirmed_at) values ('a0000000-0000-0000-0000-000000000001','a@example.invalid',now()),('a0000000-0000-0000-0000-000000000002','b@example.invalid',now());
insert into public.businesses(id,name) values ('b0000000-0000-0000-0000-000000000001','Sandbox A'),('b0000000-0000-0000-0000-000000000002','Sandbox B');
insert into public.business_memberships(business_id,user_id,role) values ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','owner'),('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002','owner');
insert into auth.sessions(id,user_id,not_after) values ('c0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',null),('c0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002',null);
do $$
declare a uuid:='d0000000-0000-0000-0000-000000000001'; b uuid:='d0000000-0000-0000-0000-000000000002';
 p text:='pri_'||repeat('a',26); t text:='txn_'||repeat('b',26); t2 text:='txn_'||repeat('d',26);
 e text:='evt_'||repeat('c',26); e2 text:='evt_'||repeat('e',26); e3 text:='evt_'||repeat('f',26);
 sim text:='ntfsimevt_'||repeat('g',26); s text:='sub_'||repeat('h',26); c text:='ctm_'||repeat('i',26);
 st timestamptz:=now()-interval '1 day'; en timestamptz:=now()+interval '29 days';
begin
 if has_function_privilege('authenticated','public.lookup_sandbox_initial_payment(text)','EXECUTE')
 or has_function_privilege('anon','public.record_sandbox_initial_payment_evidence(text,uuid,text,text,text,integer,text,timestamptz,timestamptz)','EXECUTE')
 or not has_function_privilege('service_role','public.record_sandbox_initial_payment_evidence(text,uuid,text,text,text,integer,text,timestamptz,timestamptz)','EXECUTE')
 or has_table_privilege('service_role','private.billing_sandbox_initial_payment_evidence','INSERT')
 or not (select relrowsecurity from pg_class where oid='private.billing_sandbox_initial_payment_evidence'::regclass)
 then raise exception 'Unexpected RLS or permissions'; end if;
 insert into private.billing_sandbox_checkout_attempts(id,business_id,owner_user_id,price_id,transaction_id,bound_at)
 values(a,'b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',p,t,now()),
 (b,'b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002',p,t2,now());
 perform public.record_sandbox_billing_simulation_event(sim,'transaction.completed',now(),t);
 perform public.record_sandbox_billing_event(e,'transaction.completed',now(),t);
 perform public.record_sandbox_billing_event(e2,'transaction.completed',now(),t);
 perform public.record_sandbox_billing_event(e3,'transaction.completed',now(),t2);
 if public.lookup_sandbox_initial_payment(sim) is not null then raise exception 'Simulation returned'; end if;
 if public.lookup_sandbox_initial_payment(e)->'attempt'->>'id' is distinct from a::text then raise exception 'Lookup incorrect'; end if;
 if public.record_sandbox_initial_payment_evidence(sim,a,s,c,p,2900,'USD',st,en)<>'unlinked' then raise exception 'Simulation accepted'; end if;
 if public.record_sandbox_initial_payment_evidence(e,b,s,c,p,2900,'USD',st,en)<>'unlinked' then raise exception 'Foreign transaction accepted'; end if;
 if public.record_sandbox_initial_payment_evidence(e,a,s,c,p,2899,'USD',st,en)<>'invalid' then raise exception 'Underpayment accepted'; end if;
 if public.record_sandbox_initial_payment_evidence(e,a,s,c,p,2900,'USD',st-interval '40 days',st)<>'invalid' then raise exception 'Expired period accepted'; end if;
 if public.record_sandbox_initial_payment_evidence(e,a,s,c,p,2900,'USD',st,en)<>'recorded' then raise exception 'Evidence not recorded'; end if;
 if public.record_sandbox_initial_payment_evidence(e,a,s,c,p,2900,'USD',st,en)<>'duplicate' then raise exception 'Duplicate event persisted'; end if;
 if public.record_sandbox_initial_payment_evidence(e2,a,s,c,p,2900,'USD',st,en)<>'duplicate' then raise exception 'Duplicate transaction persisted'; end if;
 if public.record_sandbox_initial_payment_evidence(e2,a,s,c,p,3000,'USD',st,en)<>'conflict' then raise exception 'Mismatched evidence overwritten'; end if;
 if public.record_sandbox_initial_payment_evidence(e3,b,s,'ctm_'||repeat('j',26),p,2900,'USD',st,en)<>'conflict' then raise exception 'Subscription rebound'; end if;
 if public.record_sandbox_initial_payment_evidence(e3,b,'sub_'||repeat('k',26),c,p,2900,'USD',st,en)<>'conflict' then raise exception 'Customer rebound'; end if;
 if (select count(*) from private.billing_sandbox_initial_payment_evidence where business_id in ('b0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000002'))<>1 or (select count(*) from private.billing_trial_entitlements where business_id in ('b0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000002'))<>0 then raise exception 'Unexpected evidence or entitlement'; end if;
 if has_function_privilege('anon','public.lookup_sandbox_portal_customer(uuid,uuid,uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.lookup_sandbox_portal_customer(uuid,uuid,uuid)','EXECUTE')
 or not has_function_privilege('service_role','public.lookup_sandbox_portal_customer(uuid,uuid,uuid)','EXECUTE') then raise exception 'Portal ACL incorrect'; end if;
 if public.lookup_sandbox_portal_customer('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001') is not null then raise exception 'No observation accepted'; end if;
 perform public.record_sandbox_billing_event('evt_'||repeat('s',26),'subscription.created',now(),s);
 if public.record_sandbox_subscription_observation('evt_'||repeat('s',26),'b0000000-0000-0000-0000-000000000001',s,c,p,'active',now(),st,en,null,null)<>'recorded' then raise exception 'Observation fixture failed'; end if;
 if public.lookup_sandbox_portal_customer('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001')->>'customer_id' is distinct from c then raise exception 'Original owner denied'; end if;
 if public.lookup_sandbox_portal_customer('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001') is not null then raise exception 'Foreign workspace accepted'; end if;
 delete from public.business_memberships where business_id='b0000000-0000-0000-0000-000000000001' and user_id='a0000000-0000-0000-0000-000000000001';
 insert into public.business_memberships(business_id,user_id,role) values('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002','owner');

 if public.lookup_sandbox_portal_customer('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000002') is not null then raise exception 'Other owner received customer portal'; end if;
 delete from public.business_memberships where business_id='b0000000-0000-0000-0000-000000000001' and user_id='a0000000-0000-0000-0000-000000000002';
 insert into public.business_memberships(business_id,user_id,role) values('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','owner');
 delete from auth.sessions where id='c0000000-0000-0000-0000-000000000001';
 if public.lookup_sandbox_portal_customer('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001') is not null then raise exception 'Revoked session accepted'; end if;
end $$;
rollback;
