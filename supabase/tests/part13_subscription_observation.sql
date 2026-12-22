-- Disposable CI only; every observation stays separate from paid access.
begin;
insert into auth.users(id,email,email_confirmed_at) values ('a0000000-0000-0000-0000-000000000001','a@example.invalid',now()),('a0000000-0000-0000-0000-000000000002','b@example.invalid',now());
insert into public.businesses(id,name) values ('b0000000-0000-0000-0000-000000000001','Sandbox A'),('b0000000-0000-0000-0000-000000000002','Sandbox B');
insert into public.business_memberships(business_id,user_id,role) values ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','owner'),('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002','owner');
do $$
declare a uuid:='d0000000-0000-0000-0000-000000000001'; w uuid:='b0000000-0000-0000-0000-000000000001'; foreign_w uuid:='b0000000-0000-0000-0000-000000000002';
 p text:='pri_'||repeat('a',26); t text:='txn_'||repeat('b',26); s text:='sub_'||repeat('c',26); c text:='ctm_'||repeat('d',26);
 pay text:='evt_'||repeat('e',26); activate text:='evt_'||repeat('f',26); due text:='evt_'||repeat('g',26); resume text:='evt_'||repeat('h',26); cancel text:='evt_'||repeat('i',26); foreign_evt text:='evt_'||repeat('j',26); sim text:='ntfsimevt_'||repeat('k',26); upd text:='evt_'||repeat('l',26); pause_evt text:='evt_'||repeat('m',26);
 st timestamptz:=now()-interval '1 day'; en timestamptz:=now()+interval '29 days'; stamp timestamptz:=now()-interval '1 hour';
begin
 if has_function_privilege('anon','public.lookup_sandbox_subscription_observation(text)','EXECUTE')
 or has_function_privilege('authenticated','public.record_sandbox_subscription_observation(text,uuid,text,text,text,text,timestamptz,timestamptz,timestamptz,text,timestamptz)','EXECUTE')
 or not has_function_privilege('service_role','public.record_sandbox_subscription_observation(text,uuid,text,text,text,text,timestamptz,timestamptz,timestamptz,text,timestamptz)','EXECUTE')
 or has_table_privilege('service_role','private.billing_sandbox_subscription_state','UPDATE')
 or not (select relrowsecurity from pg_class where oid='private.billing_sandbox_subscription_state'::regclass)
 then raise exception 'Unexpected RLS or grant'; end if;
 insert into private.billing_sandbox_checkout_attempts(id,business_id,owner_user_id,price_id,transaction_id,bound_at)
 values(a,w,'a0000000-0000-0000-0000-000000000001',p,t,now());
 perform public.record_sandbox_billing_event(pay,'transaction.completed',stamp,t);
 perform public.record_sandbox_billing_event(activate,'subscription.activated',stamp,s);
 perform public.record_sandbox_billing_event(due,'subscription.past_due',stamp,s);
 perform public.record_sandbox_billing_event(resume,'subscription.resumed',stamp,s);
 perform public.record_sandbox_billing_event(cancel,'subscription.canceled',stamp,s);
 perform public.record_sandbox_billing_event(upd,'subscription.updated',stamp,s);
 perform public.record_sandbox_billing_event(pause_evt,'subscription.paused',stamp,s);
 perform public.record_sandbox_billing_event(foreign_evt,'subscription.activated',stamp,'sub_'||repeat('z',26));
 perform public.record_sandbox_billing_simulation_event(sim,'subscription.activated',stamp,s);
 if public.lookup_sandbox_subscription_observation(activate) is not null then raise exception 'Unpaid link accepted'; end if;
 if public.record_sandbox_subscription_observation(activate,w,s,c,p,'active',stamp,st,en,null,null)<>'unlinked' then raise exception 'Unpaid write accepted'; end if;
 if public.record_sandbox_initial_payment_evidence(pay,a,s,c,p,2900,'USD',st,en)<>'recorded' then raise exception 'Fixture failed'; end if;
 if public.lookup_sandbox_subscription_observation(activate)->>'business_id' is distinct from w::text
 or public.lookup_sandbox_subscription_observation(sim) is not null or public.lookup_sandbox_subscription_observation(pay) is not null
 or public.lookup_sandbox_subscription_observation(foreign_evt) is not null then raise exception 'Incorrect lookup'; end if;
 if public.record_sandbox_subscription_observation(sim,w,s,c,p,'active',stamp,st,en,null,null)<>'unlinked'
 or public.record_sandbox_subscription_observation(foreign_evt,w,s,c,p,'active',stamp,st,en,null,null)<>'unlinked'
 or public.record_sandbox_subscription_observation(activate,foreign_w,s,c,p,'active',stamp,st,en,null,null)<>'unlinked'
 or public.record_sandbox_subscription_observation(activate,w,s,'ctm_'||repeat('z',26),p,'active',stamp,st,en,null,null)<>'unlinked'
 or public.record_sandbox_subscription_observation(activate,w,s,c,'pri_'||repeat('z',26),'active',stamp,st,en,null,null)<>'unlinked'
 then raise exception 'Foreign/simulated evidence accepted'; end if;
 if public.record_sandbox_subscription_observation(activate,w,s,c,p,'active',stamp,null,null,null,null)<>'invalid'
 or public.record_sandbox_subscription_observation(activate,w,s,c,p,'active',stamp,st,en,'cancel',null)<>'invalid'
 or public.record_sandbox_subscription_observation(activate,w,s,c,p,'active',now()+interval '1 day',st,en,null,null)<>'invalid'
 then raise exception 'Invalid observation accepted'; end if;
 if public.record_sandbox_subscription_observation(activate,w,s,c,p,'active',stamp,st,en,null,null)<>'recorded' then raise exception 'Initial observation failed'; end if;
 if public.record_sandbox_subscription_observation(activate,w,s,c,p,'active',stamp,st,en,null,null)<>'duplicate' then raise exception 'Replay failed'; end if;
 if public.record_sandbox_subscription_observation(due,w,s,c,p,'past_due',stamp,st,en,null,null)<>'conflict' then raise exception 'Equal-version conflict accepted'; end if;
 if public.record_sandbox_subscription_observation(due,w,s,c,p,'past_due',stamp+interval '1 minute',st,en,null,null)<>'updated' then raise exception 'Past due failed'; end if;
 if public.record_sandbox_subscription_observation(activate,w,s,c,p,'active',stamp,st,en,null,null)<>'stale' then raise exception 'Stale active accepted'; end if;
 if public.record_sandbox_subscription_observation(resume,w,s,c,p,'active',stamp+interval '2 minutes',st,en,null,null)<>'updated' then raise exception 'Recovery failed'; end if;
 if public.record_sandbox_subscription_observation(upd,w,s,c,p,'active',stamp+interval '3 minutes',st,en,'pause',en)<>'updated' then raise exception 'Scheduled pause failed'; end if;
 if public.record_sandbox_subscription_observation(pause_evt,w,s,c,p,'paused',stamp+interval '4 minutes',null,null,null,null)<>'updated' then raise exception 'Immediate pause failed'; end if;
 if public.record_sandbox_subscription_observation(resume,w,s,c,p,'active',stamp+interval '5 minutes',en,en+interval '30 days',null,null)<>'updated' then raise exception 'Renewal observation failed'; end if;
 if public.record_sandbox_subscription_observation(cancel,w,s,c,p,'canceled',stamp+interval '6 minutes',null,null,null,null)<>'updated' then raise exception 'Cancellation failed'; end if;
 if public.record_sandbox_subscription_observation(resume,w,s,c,p,'active',stamp+interval '7 minutes',st,en,null,null)<>'conflict' then raise exception 'Canceled subscription revived'; end if;
 if (select count(*) from private.billing_sandbox_subscription_state)<>1
 or (select provider_status from private.billing_sandbox_subscription_state where subscription_id=s)<>'canceled'
 or (select count(*) from private.billing_sandbox_initial_payment_evidence)<>1
 or (select count(*) from private.billing_trial_entitlements)<>0 or (select count(*) from private.billing_trial_claims)<>0
 then raise exception 'Unexpected state, evidence or access'; end if;
end $$;
rollback;
