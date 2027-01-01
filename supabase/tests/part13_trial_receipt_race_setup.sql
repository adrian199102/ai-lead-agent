-- Disposable workflow only. Six isolated synthetic tenants; no hosted policy seed.
begin;
insert into auth.users(id,email,email_confirmed_at)
select ('a0000000-0000-0000-0000-0000000000'||n)::uuid,'receipt-race-'||n||'@example.invalid',now() from generate_series(71,76) n;
insert into auth.sessions(id,user_id,not_after)
select ('c0000000-0000-0000-0000-0000000000'||n)::uuid,('a0000000-0000-0000-0000-0000000000'||n)::uuid,null from generate_series(71,76) n;
insert into public.businesses(id,name)
select ('b0000000-0000-0000-0000-0000000000'||n)::uuid,'Receipt race '||n from generate_series(71,76) n;
insert into public.business_memberships(business_id,user_id,role)
select ('b0000000-0000-0000-0000-0000000000'||n)::uuid,('a0000000-0000-0000-0000-0000000000'||n)::uuid,'owner' from generate_series(71,76) n;
insert into private.billing_trial_entitlements(business_id,trial_starts_at,trial_ends_at)
select ('b0000000-0000-0000-0000-0000000000'||n)::uuid,now()-interval '1 hour',now()-interval '1 hour'+interval '336 hours' from generate_series(71,76) n;
insert into private.billing_trial_claims(owner_user_id,business_id,claimed_at)
select ('a0000000-0000-0000-0000-0000000000'||n)::uuid,('b0000000-0000-0000-0000-0000000000'||n)::uuid,now()-interval '1 hour' from generate_series(71,76) n;
insert into private.billing_trial_usage_policies(business_id,enabled,token_limit,model_call_limit)
select ('b0000000-0000-0000-0000-0000000000'||n)::uuid,true,100,case when n=76 then 1 else 5 end from generate_series(71,76) n;
do $$
declare a uuid:='b0000000-0000-0000-0000-000000000071'; b uuid:='b0000000-0000-0000-0000-000000000072';
 c uuid:='b0000000-0000-0000-0000-000000000073'; d uuid:='b0000000-0000-0000-0000-000000000074';
 e uuid:='b0000000-0000-0000-0000-000000000075'; f uuid:='b0000000-0000-0000-0000-000000000076'; tenant uuid;
begin
 -- A and C start with a settled receipt; B has an outstanding attempt.
 foreach tenant in array array[a,b,c,d] loop
  if private.reserve_trial_model_budget(tenant,'qualify','first',20) is distinct from 'reserved' then raise exception 'Initial reservation failed'; end if;
 end loop;
 foreach tenant in array array[a,c,d] loop
  if public.record_trial_api_usage(tenant,'qualify','first',10) is distinct from 'within_reservation' then raise exception 'Initial receipt failed'; end if;
 end loop;
 -- Pending receipt must roll back even the preceding authenticated API admission.
 begin
  perform public.reserve_trial_api_extraction(b,'a0000000-0000-0000-0000-000000000072','c0000000-0000-0000-0000-000000000072','qualify','pending-denied',repeat('a',64),null,1);
  raise exception 'Pending API attempt admitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 if exists(select 1 from private.api_extraction_reservations where business_id=b and event_key='pending-denied') then raise exception 'Pending API attempt persisted'; end if;
 -- Eligibility boundaries on the final archived implementation, not the pre-receipt helper.
 update private.billing_trial_usage_policies set enabled=false where business_id=e;
 if private.reserve_trial_model_budget(e,'ice','disabled',1) is distinct from 'no_policy' then raise exception 'Disabled policy admitted'; end if;
 update private.billing_trial_usage_policies set enabled=true where business_id=e;
 update private.billing_trial_claims set claimed_at=claimed_at-interval '1 second' where business_id=e;
 if private.reserve_trial_model_budget(e,'ice','bad-claim',1) is distinct from 'no_trial' then raise exception 'Mismatched claim admitted'; end if;
 update private.billing_trial_claims set claimed_at=claimed_at+interval '1 second' where business_id=e;
 update private.billing_trial_entitlements set trial_starts_at=now()+interval '1 day',trial_ends_at=now()+interval '1 day'+interval '336 hours' where business_id=e;
 if private.reserve_trial_model_budget(e,'ice','future',1) is distinct from 'expired' then raise exception 'Future trial admitted'; end if;
 update private.billing_trial_entitlements set trial_starts_at=now()-interval '336 hours',trial_ends_at=now() where business_id=e;
 if private.reserve_trial_model_budget(e,'ice','expired',1) is distinct from 'expired' then raise exception 'Expired trial admitted'; end if;
 update private.billing_trial_entitlements set trial_starts_at=now()-interval '1 hour',trial_ends_at=now()-interval '1 hour'+interval '336 hours' where business_id=e;
 if private.reserve_trial_model_budget(e,'qualify','exact',100) is distinct from 'reserved' then raise exception 'Exact token reservation denied'; end if;
 if public.record_trial_api_usage(e,'qualify','exact',1) is distinct from 'within_reservation' then raise exception 'Exact token receipt denied'; end if;
 if private.reserve_trial_model_budget(e,'inbound','over-limit',1) is distinct from 'limit' then raise exception 'Token ceiling or no-refund failed'; end if;
 if private.reserve_trial_model_budget(f,'qualify','one-call',10) is distinct from 'reserved' then raise exception 'Exact call reservation denied'; end if;
 if public.record_trial_api_usage(f,'qualify','one-call',1) is distinct from 'within_reservation' then raise exception 'Exact call receipt denied'; end if;
 if private.reserve_trial_model_budget(f,'ice','over-call-limit',1) is distinct from 'limit' then raise exception 'Call ceiling failed'; end if;
end $$;
commit;
