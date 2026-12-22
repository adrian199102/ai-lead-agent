-- Disposable only; prior checkout evidence intentionally historical for renewal.
begin;
insert into auth.users(id,email,email_confirmed_at) values ('a0000000-0000-0000-0000-000000000001','a@example.invalid',now()),('a0000000-0000-0000-0000-000000000002','b@example.invalid',now());
insert into public.businesses(id,name) values ('b0000000-0000-0000-0000-000000000001','Sandbox A'),('b0000000-0000-0000-0000-000000000002','Sandbox B');
insert into public.business_memberships(business_id,user_id,role) values ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','owner'),('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002','owner');
do $$
declare w uuid:='b0000000-0000-0000-0000-000000000001'; foreign_w uuid:='b0000000-0000-0000-0000-000000000002'; a uuid:='d0000000-0000-0000-0000-000000000001';
 p text:='pri_'||repeat('a',26); t text:='txn_'||repeat('b',26); t2 text:='txn_'||repeat('c',26); t3 text:='txn_'||repeat('d',26);
 s text:='sub_'||repeat('e',26); c text:='ctm_'||repeat('f',26);
 init text:='evt_'||repeat('g',26); renewal text:='evt_'||repeat('h',26); overlap_evt text:='evt_'||repeat('i',26); sub_evt text:='evt_'||repeat('j',26); adjustment_evt text:='evt_'||repeat('k',26); sim text:='ntfsimevt_'||repeat('l',26); gap_evt text:='evt_'||repeat('m',26);
 st timestamptz:=now()-interval '1 day'; en timestamptz:=now()+interval '29 days'; old_st timestamptz:=now()-interval '31 days'; checked timestamptz;
 refund jsonb:=jsonb_build_array(jsonb_build_object('id','adj_'||repeat('n',26),'action','refund','status','pending_approval','type','partial'));
begin
 if has_function_privilege('authenticated','public.inspect_sandbox_payment_coverage(uuid)','EXECUTE')
 or has_function_privilege('anon','public.record_sandbox_renewal_evidence(text,uuid,text,text,text,text,integer,text,timestamptz,timestamptz)','EXECUTE')
 or not has_function_privilege('service_role','public.record_sandbox_adjustment_review(text,uuid,text,text,text,timestamptz,jsonb)','EXECUTE')
 or has_table_privilege('service_role','private.billing_sandbox_renewal_evidence','INSERT')
 or has_table_privilege('service_role','private.billing_sandbox_adjustment_reviews','UPDATE')
 or not (select relrowsecurity from pg_class where oid='private.billing_sandbox_adjustment_reviews'::regclass)
 then raise exception 'Unexpected permissions'; end if;
 if public.inspect_sandbox_payment_coverage(w)<>'no_payment' then raise exception 'Unpaid candidate'; end if;
 insert into private.billing_sandbox_checkout_attempts(id,business_id,owner_user_id,price_id,transaction_id,bound_at)
 values(a,w,'a0000000-0000-0000-0000-000000000001',p,t,now());
 perform public.record_sandbox_billing_event(init,'transaction.completed',old_st,t);
 perform public.record_sandbox_billing_event(renewal,'transaction.completed',st,t2);
 perform public.record_sandbox_billing_event(overlap_evt,'transaction.completed',st,t3);
 perform public.record_sandbox_billing_event(gap_evt,'transaction.completed',st,'txn_'||repeat('z',26));
 perform public.record_sandbox_billing_event(sub_evt,'subscription.updated',st,s);
 perform public.record_sandbox_billing_simulation_event(sim,'transaction.completed',st,t2);
 -- Historical payment seeded only in disposable fixture: previous migration
 -- tests independently exercise trusted initial evidence writes.
 insert into private.billing_sandbox_initial_payment_evidence(attempt_id,business_id,transaction_id,subscription_id,customer_id,price_id,first_event_id,amount_minor,currency,period_starts_at,period_ends_at)
 values(a,w,t,s,c,p,init,2900,'USD',old_st,st);
 if public.lookup_sandbox_renewal_event(init,w) is not null or public.lookup_sandbox_renewal_event(sim,w) is not null or public.lookup_sandbox_renewal_event(renewal,foreign_w) is not null
 or public.lookup_sandbox_renewal_event(renewal,w)->>'subscription_id' is distinct from s then raise exception 'Incorrect renewal lookup'; end if;
 if public.record_sandbox_subscription_observation(sub_evt,w,s,c,p,'active',st,st,en,null,null)<>'recorded' then raise exception 'Subscription fixture'; end if;
 if public.inspect_sandbox_payment_coverage(w)<>'renewal_unverified' then raise exception 'Active without renewal accepted'; end if;
 if public.record_sandbox_renewal_evidence(sim,w,t2,s,c,p,2900,'USD',st,en)<>'unlinked'
 or public.record_sandbox_renewal_evidence(renewal,foreign_w,t2,s,c,p,2900,'USD',st,en)<>'unlinked'
 or public.record_sandbox_renewal_evidence(init,w,t,s,c,p,2900,'USD',st,en)<>'unlinked'
 or public.record_sandbox_renewal_evidence(renewal,w,t2,s,c,p,2899,'USD',st,en)<>'invalid'
 or public.record_sandbox_renewal_evidence(gap_evt,w,'txn_'||repeat('z',26),s,c,p,2900,'USD',st+interval '1 hour',en)<>'gap'
 then raise exception 'Invalid renewal accepted'; end if;
 if public.record_sandbox_renewal_evidence(renewal,w,t2,s,c,p,2900,'USD',st,en)<>'recorded'
 or public.record_sandbox_renewal_evidence(renewal,w,t2,s,c,p,2900,'USD',st,en)<>'duplicate'
 or public.record_sandbox_renewal_evidence(renewal,w,t2,s,c,p,3000,'USD',st,en)<>'conflict'
 or public.record_sandbox_renewal_evidence(overlap_evt,w,t3,s,c,p,2900,'USD',st+interval '1 hour',en)<>'conflict'
 then raise exception 'Renewal deduplication failed'; end if;
 if public.lookup_sandbox_adjustment_review(renewal,w)->>'transaction_id' is distinct from t2 or public.lookup_sandbox_adjustment_review(sim,w) is not null or public.lookup_sandbox_adjustment_review(overlap_evt,w) is not null then raise exception 'Adjustment lookup invalid'; end if;
 if public.inspect_sandbox_payment_coverage(w)<>'adjustment_review_required' then raise exception 'Unreviewed adjustment accepted'; end if;
 checked:=clock_timestamp()-interval '1 millisecond';
 if public.record_sandbox_adjustment_review(renewal,foreign_w,t2,s,c,checked,'[]')<>'unlinked'
 or public.record_sandbox_adjustment_review(renewal,w,t2,s,c,checked,'[{"id":"bad"}]')<>'invalid'
 or public.record_sandbox_adjustment_review(renewal,w,t2,s,c,checked,refund||refund)<>'invalid'
 then raise exception 'Invalid adjustment review accepted'; end if;
 if public.record_sandbox_adjustment_review(renewal,w,t2,s,c,checked,'[]')<>'recorded'
 or public.record_sandbox_adjustment_review(renewal,w,t2,s,c,checked,'[]')<>'duplicate'
 then raise exception 'Review deduplication failed'; end if;
 -- statement_timestamp is fixed for the whole DO; use an earlier valid review
 -- timestamp so that the following diagnostic sees it as already observed.
 if public.inspect_sandbox_payment_coverage(w)<>'payment_covered_candidate' then raise exception 'Coverage diagnostic failed'; end if;
 perform public.record_sandbox_billing_event(adjustment_evt,'adjustment.created',st,'adj_'||repeat('n',26));
 if public.inspect_sandbox_payment_coverage(w)<>'event_review_required' then raise exception 'Unprocessed adjustment not blocked'; end if;
 if public.record_sandbox_adjustment_review(renewal,w,t2,s,c,clock_timestamp(),refund)<>'updated' then raise exception 'Refund review failed'; end if;
 if public.inspect_sandbox_payment_coverage(w)<>'adjustment_hold' then raise exception 'Refund not held'; end if;
 if public.record_sandbox_adjustment_review(renewal,w,t2,s,c,clock_timestamp(),'[]')<>'updated'
 or public.inspect_sandbox_payment_coverage(w)<>'adjustment_hold' then raise exception 'Automatic hold clearance'; end if;
 if (select count(*) from private.billing_sandbox_renewal_evidence)<>1
 or (select count(*) from private.billing_sandbox_initial_payment_evidence)<>1
 or (select count(*) from private.billing_trial_entitlements)<>0 or (select count(*) from private.billing_trial_claims)<>0
 then raise exception 'Unexpected records or access'; end if;
end $$;
rollback;
