-- Disposable only; two paid-evidence tenants, never real payments or entitlements.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('a0000000-0000-0000-0000-000000000081','lifecycle-a@example.invalid',now()),
 ('a0000000-0000-0000-0000-000000000082','lifecycle-b@example.invalid',now());
insert into auth.sessions(id,user_id,not_after) values
 ('c0000000-0000-0000-0000-000000000081','a0000000-0000-0000-0000-000000000081',null),
 ('c0000000-0000-0000-0000-000000000082','a0000000-0000-0000-0000-000000000082',null);
insert into public.businesses(id,name) values
 ('b0000000-0000-0000-0000-000000000081','Lifecycle A'),('b0000000-0000-0000-0000-000000000082','Lifecycle B');
insert into public.business_memberships(business_id,user_id,role) values
 ('b0000000-0000-0000-0000-000000000081','a0000000-0000-0000-0000-000000000081','owner'),
 ('b0000000-0000-0000-0000-000000000082','a0000000-0000-0000-0000-000000000082','owner');
do $$
declare
 a uuid:='b0000000-0000-0000-0000-000000000081'; b uuid:='b0000000-0000-0000-0000-000000000082';
 p text:='pri_'||repeat('p',26); st timestamptz:=now()-interval '1 day'; en timestamptz:=st+interval '30 days';
 n integer; x uuid; u uuid; attempt uuid; ch text; rh text; sh text; customer text; initial_tx text; renewal_tx text; initial_evt text; renewal_evt text; sub_evt text;
begin
 for n in 81..82 loop
  x:=('b0000000-0000-0000-0000-0000000000'||n)::uuid; u:=('a0000000-0000-0000-0000-0000000000'||n)::uuid;
  attempt:=('d0000000-0000-0000-0000-0000000000'||n)::uuid;
  ch:=case when n=81 then 'a' else 'b' end; rh:=case when n=81 then 'c' else 'd' end; sh:=case when n=81 then 'e' else 'f' end;
  customer:='ctm_'||repeat(ch,26); initial_tx:='txn_'||repeat(ch,26); renewal_tx:='txn_'||repeat(rh,26);
  initial_evt:='evt_'||repeat(ch,26); renewal_evt:='evt_'||repeat(rh,26); sub_evt:='evt_'||repeat(sh,26);
  insert into private.billing_sandbox_checkout_attempts(id,business_id,owner_user_id,price_id,transaction_id,bound_at) values(attempt,x,u,p,initial_tx,now());
  perform public.record_sandbox_billing_event(initial_evt,'transaction.completed',st-interval '30 days',initial_tx);
  perform public.record_sandbox_billing_event(renewal_evt,'transaction.completed',st,renewal_tx);
  perform public.record_sandbox_billing_event(sub_evt,'subscription.updated',st,'sub_'||repeat(ch,26));
  -- Historical evidence is synthetic; the earlier rehearsal exercises initial payment RPC.
  insert into private.billing_sandbox_initial_payment_evidence(attempt_id,business_id,transaction_id,subscription_id,customer_id,price_id,first_event_id,amount_minor,currency,period_starts_at,period_ends_at)
  values(attempt,x,initial_tx,'sub_'||repeat(ch,26),customer,p,initial_evt,2900,'USD',st-interval '30 days',st);
  if public.record_sandbox_subscription_observation(sub_evt,x,'sub_'||repeat(ch,26),customer,p,'active',st,st,en,null,null) is distinct from 'recorded' then raise exception 'Observation fixture failed'; end if;
  if public.inspect_sandbox_payment_coverage(x) is distinct from 'renewal_unverified' then raise exception 'Observed renewal mistaken for payment'; end if;
  if public.record_sandbox_renewal_evidence(renewal_evt,x,renewal_tx,'sub_'||repeat(ch,26),customer,p,2900,'USD',st,en) is distinct from 'recorded' then raise exception 'Renewal evidence failed'; end if;
  if public.inspect_sandbox_payment_coverage(x) is distinct from 'adjustment_review_required' then raise exception 'Unreviewed renewal covered'; end if;
  if public.record_sandbox_adjustment_review(renewal_evt,x,renewal_tx,'sub_'||repeat(ch,26),customer,clock_timestamp(),'[]') is distinct from 'recorded' then raise exception 'Clean review failed'; end if;
  if public.inspect_sandbox_payment_coverage(x) is distinct from 'payment_covered_candidate' then raise exception 'Clean renewal diagnostic missing'; end if;
 end loop;
 -- The renewal lookup is a candidate, not authorization; a signed event alone
 -- does not prove provider linkage. Write must reject mismatched binding.
 if public.record_sandbox_renewal_evidence('evt_'||repeat('c',26),b,'txn_'||repeat('c',26),'sub_'||repeat('a',26),'ctm_'||repeat('a',26),p,2900,'USD',st,en) is distinct from 'unlinked' then raise exception 'Foreign renewal accepted'; end if;
 if public.record_sandbox_renewal_evidence('evt_'||repeat('c',26),b,'txn_'||repeat('c',26),'sub_'||repeat('b',26),'ctm_'||repeat('b',26),p,2900,'USD',st,en) is distinct from 'conflict' then raise exception 'Existing renewal rebound'; end if;
 if public.lookup_sandbox_adjustment_review('evt_'||repeat('c',26),b) is not null then raise exception 'Foreign adjustment lookup'; end if;
 if public.record_sandbox_adjustment_review('evt_'||repeat('c',26),b,'txn_'||repeat('c',26),'sub_'||repeat('a',26),'ctm_'||repeat('a',26),clock_timestamp(),'[]') is distinct from 'unlinked' then raise exception 'Foreign review accepted'; end if;
 if public.lookup_sandbox_portal_customer(a,'a0000000-0000-0000-0000-000000000082','c0000000-0000-0000-0000-000000000082') is not null then raise exception 'Foreign portal lookup'; end if;
end $$;
-- Positive payment evidence is still only diagnostic for each authenticated owner.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
do $$
declare n integer; r jsonb; x uuid;
begin
 for n in 81..82 loop
  x:=('b0000000-0000-0000-0000-0000000000'||n)::uuid;
  perform set_config('request.jwt.claim.sub','a0000000-0000-0000-0000-0000000000'||n,true);
  perform set_config('request.jwt.claims',jsonb_build_object('session_id','c0000000-0000-0000-0000-0000000000'||n)::text,true);
  r:=public.inspect_workspace_billing_status(x);
  if r->>'sandbox_payment_status' is distinct from 'payment_covered_candidate' or r->>'access_granted' is distinct from 'false' or r->>'trial_status' is distinct from 'not_started' then raise exception 'Paid evidence granted access'; end if;
  begin
   perform public.inspect_workspace_billing_status(('b0000000-0000-0000-0000-0000000000'||(163-n))::uuid);
   raise exception 'Foreign owner status disclosed' using errcode='XX000';
  exception when sqlstate '42501' then null; end;
 end loop;
end $$;
reset role;
do $$
declare a uuid:='b0000000-0000-0000-0000-000000000081'; b uuid:='b0000000-0000-0000-0000-000000000082';
 p text:='pri_'||repeat('p',26); st timestamptz:=now()-interval '1 day'; en timestamptz:=st+interval '30 days';
 review_time timestamptz:=clock_timestamp()-interval '1 second';
 refund jsonb:=jsonb_build_array(jsonb_build_object('id','adj_'||repeat('r',26),'action','refund','status','approved','type','partial'));
begin
 -- Prior-period late positive finding must stick across a clean renewal.
 if public.record_sandbox_adjustment_review('evt_'||repeat('a',26),a,'txn_'||repeat('a',26),'sub_'||repeat('a',26),'ctm_'||repeat('a',26),review_time,'[]') is distinct from 'recorded' then raise exception 'Historical clean review failed'; end if;
 if public.record_sandbox_adjustment_review('evt_'||repeat('a',26),a,'txn_'||repeat('a',26),'sub_'||repeat('a',26),'ctm_'||repeat('a',26),review_time-interval '1 second',refund) is distinct from 'stale' then raise exception 'Late refund not recorded as stale'; end if;
 if public.inspect_sandbox_payment_coverage(a) is distinct from 'adjustment_hold' or public.inspect_sandbox_payment_coverage(b) is distinct from 'payment_covered_candidate' then raise exception 'Historical hold or tenant isolation failed'; end if;
 if public.record_sandbox_adjustment_review('evt_'||repeat('a',26),a,'txn_'||repeat('a',26),'sub_'||repeat('a',26),'ctm_'||repeat('a',26),clock_timestamp(),'[]') is distinct from 'updated' then raise exception 'Later scan failed'; end if;
 if public.inspect_sandbox_payment_coverage(a) is distinct from 'adjustment_hold' then raise exception 'Later clean scan cleared hold'; end if;
 -- Unlinked adjustment events conservatively block fresh coverage across QA
 -- until a new complete provider scan. This is deliberate, not tenant attribution.
 perform public.record_sandbox_billing_event('evt_'||repeat('g',26),'adjustment.created',st,'adj_'||repeat('r',26));
 if public.inspect_sandbox_payment_coverage(b) is distinct from 'event_review_required' then raise exception 'Unknown adjustment event ignored'; end if;
 if public.record_sandbox_adjustment_review('evt_'||repeat('d',26),b,'txn_'||repeat('d',26),'sub_'||repeat('b',26),'ctm_'||repeat('b',26),clock_timestamp(),'[]') is distinct from 'updated' then raise exception 'Independent rescan failed'; end if;
 if public.inspect_sandbox_payment_coverage(b) is distinct from 'payment_covered_candidate' or public.inspect_sandbox_payment_coverage(a) is distinct from 'adjustment_hold' then raise exception 'Rescan isolation failed'; end if;
 -- Canceled observation must invalidate coverage and reject resurrection.
 perform public.record_sandbox_billing_event('evt_'||repeat('h',26),'subscription.canceled',st+interval '1 second','sub_'||repeat('b',26));
 if public.record_sandbox_subscription_observation('evt_'||repeat('h',26),b,'sub_'||repeat('b',26),'ctm_'||repeat('b',26),p,'canceled',st+interval '1 second',st,en,null,null) is distinct from 'updated' then raise exception 'Cancellation failed'; end if;
 if public.inspect_sandbox_payment_coverage(b) is distinct from 'subscription_unverified' then raise exception 'Canceled payment still covered'; end if;
 if public.record_sandbox_subscription_observation('evt_'||repeat('f',26),b,'sub_'||repeat('b',26),'ctm_'||repeat('b',26),p,'active',st,st,en,null,null) is distinct from 'stale' then raise exception 'Stale active replay accepted'; end if;
 if public.record_sandbox_subscription_observation('evt_'||repeat('f',26),b,'sub_'||repeat('b',26),'ctm_'||repeat('b',26),p,'active',st+interval '2 seconds',st,en,null,null) is distinct from 'conflict' then raise exception 'Canceled subscription resurrected'; end if;
 if (select count(*) from private.billing_sandbox_renewal_evidence where subscription_id in ('sub_'||repeat('a',26),'sub_'||repeat('b',26)))<>2
 or not exists(select 1 from private.billing_sandbox_adjustment_reviews where transaction_id='txn_'||repeat('a',26) and ever_adjusted)
 or exists(select 1 from private.billing_trial_entitlements where business_id in (a,b)) then raise exception 'Unexpected ledger or trial entitlement'; end if;
end $$;
rollback;
