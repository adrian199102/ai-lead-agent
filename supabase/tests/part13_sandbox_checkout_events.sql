-- Disposable CI exclusively; no Paddle calls or real data.
begin;
insert into auth.users(id,email,email_confirmed_at) values ('a0000000-0000-0000-0000-000000000001','a@example.invalid',now()),('a0000000-0000-0000-0000-000000000002','b@example.invalid',now());
insert into public.businesses(id,name) values ('b0000000-0000-0000-0000-000000000001','Sandbox A'),('b0000000-0000-0000-0000-000000000002','Sandbox B');
insert into public.business_memberships(business_id,user_id,role) values ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','owner'),('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002','owner');
insert into auth.sessions(id,user_id,not_after) values ('c0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',null);
do $$
declare a jsonb; aid uuid; u uuid:='a0000000-0000-0000-0000-000000000001'; s uuid:='c0000000-0000-0000-0000-000000000001'; b uuid:='b0000000-0000-0000-0000-000000000001'; p text:='pri_'||repeat('a',26); t text:='txn_'||repeat('b',26); e text:='evt_'||repeat('c',26); ts timestamptz:=now();
begin
 if has_function_privilege('authenticated','public.begin_sandbox_checkout(uuid,uuid,uuid,text)','execute') or has_function_privilege('anon','public.record_sandbox_billing_event(text,text,timestamptz,text)','execute') or not has_function_privilege('service_role','public.bind_sandbox_checkout(uuid,text,uuid,uuid)','execute') or has_table_privilege('service_role','private.billing_sandbox_events','INSERT') then raise exception 'Unexpected grants'; end if;
 if public.begin_sandbox_checkout('b0000000-0000-0000-0000-000000000002',u,s,p)->>'status'<>'forbidden' then raise exception 'Foreign workspace admitted'; end if;
 a:=public.begin_sandbox_checkout(b,u,s,p); aid:=(a->>'id')::uuid;
 if a->>'status'<>'reserved' or aid is null then raise exception 'Reservation failed'; end if;
 if public.begin_sandbox_checkout(b,u,s,p)->>'status'<>'pending' then raise exception 'Second reservation admitted'; end if;
 if not public.bind_sandbox_checkout(aid,t,u,s) then raise exception 'Bind failed'; end if;
 if public.bind_sandbox_checkout(aid,'txn_'||repeat('d',26),u,s) then raise exception 'Overwrite allowed'; end if;
 if public.record_sandbox_billing_event(e,'transaction.completed',ts,t)<>'recorded' then raise exception 'Event not recorded'; end if;
 if public.record_sandbox_billing_event(e,'transaction.completed',ts,t)<>'duplicate' then raise exception 'Event not deduplicated'; end if;
 if public.record_sandbox_billing_event(e,'transaction.canceled',ts,t)<>'conflict' then raise exception 'Conflicting event accepted'; end if;
 delete from auth.sessions where id=s;
 if public.begin_sandbox_checkout(b,u,s,p)->>'status'<>'unauthorized' then raise exception 'Revoked session admitted'; end if;
 if (select count(*) from private.billing_sandbox_checkout_attempts)<>1 or (select count(*) from private.billing_sandbox_events)<>1 or (select count(*) from private.billing_trial_entitlements)<>0 then raise exception 'Unexpected row counts or entitlement'; end if;
end $$;
rollback;
