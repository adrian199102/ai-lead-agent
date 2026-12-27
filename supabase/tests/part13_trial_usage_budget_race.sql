-- Disposable CI only: one real concurrent admission across two sources.
insert into auth.users(id,email,email_confirmed_at) values('a0000000-0000-0000-0000-000000000021','race-budget@example.invalid',now());
insert into public.businesses(id,name) values('b0000000-0000-0000-0000-000000000021','Budget concurrency');
begin;
insert into private.billing_trial_entitlements(business_id,trial_starts_at,trial_ends_at) values('b0000000-0000-0000-0000-000000000021',now(),now()+interval '336 hours');
insert into private.billing_trial_claims(owner_user_id,business_id,claimed_at) values('a0000000-0000-0000-0000-000000000021','b0000000-0000-0000-0000-000000000021',now());
insert into private.billing_trial_usage_policies(business_id,enabled,token_limit,model_call_limit) values('b0000000-0000-0000-0000-000000000021',true,100,1);
commit;
