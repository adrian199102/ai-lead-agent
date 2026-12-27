-- Disposable database only. No hosted fixtures.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('a0000000-0000-0000-0000-000000000041','billing-owner@example.invalid',now()),
 ('a0000000-0000-0000-0000-000000000042','billing-other@example.invalid',now());
insert into auth.sessions(id,user_id,not_after) values
 ('c0000000-0000-0000-0000-000000000041','a0000000-0000-0000-0000-000000000041',null);
insert into public.businesses(id,name) values
 ('b0000000-0000-0000-0000-000000000041','Billing QA'),('b0000000-0000-0000-0000-000000000042','Foreign QA');
insert into public.business_memberships(business_id,user_id,role) values
 ('b0000000-0000-0000-0000-000000000041','a0000000-0000-0000-0000-000000000041','owner'),
 ('b0000000-0000-0000-0000-000000000042','a0000000-0000-0000-0000-000000000042','owner');
do $$ begin
 if has_function_privilege('anon','public.inspect_workspace_billing_status(uuid)','EXECUTE')
 or has_function_privilege('service_role','public.inspect_workspace_billing_status(uuid)','EXECUTE')
 or not has_function_privilege('authenticated','public.inspect_workspace_billing_status(uuid)','EXECUTE')
 then raise exception 'Unexpected status permission'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-0000-0000-000000000041',true);
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claims','{"session_id":"c0000000-0000-0000-0000-000000000041"}',true);
do $$
declare r jsonb;
begin
 r:=public.inspect_workspace_billing_status('b0000000-0000-0000-0000-000000000041');
 if r->>'trial_status' is distinct from 'not_started' or r->>'budget_status' is distinct from 'not_configured'
 or r->>'sandbox_payment_status' is distinct from 'no_payment' or r->>'access_granted' is distinct from 'false' then raise exception 'Missing evidence status'; end if;
 begin
  perform public.inspect_workspace_billing_status('b0000000-0000-0000-0000-000000000042');
  raise exception 'Foreign billing status disclosed' using errcode='XX000';
 exception when sqlstate '42501' then null; end;
end $$;
reset role;
insert into private.billing_trial_entitlements(business_id,trial_starts_at,trial_ends_at) values('b0000000-0000-0000-0000-000000000041',now()-interval '1 hour',now()-interval '1 hour'+interval '336 hours');
insert into private.billing_trial_claims(owner_user_id,business_id,claimed_at) values('a0000000-0000-0000-0000-000000000041','b0000000-0000-0000-0000-000000000041',now()-interval '1 hour');
insert into private.billing_trial_usage_policies(business_id,enabled,token_limit,model_call_limit,reserved_tokens,reserved_calls) values('b0000000-0000-0000-0000-000000000041',true,100,2,100,1);
set local role authenticated;
do $$
declare r jsonb;
begin
 r:=public.inspect_workspace_billing_status('b0000000-0000-0000-0000-000000000041');
 if r->>'trial_status' is distinct from 'trialing' or r->>'budget_status' is distinct from 'exhausted'
 or r->>'reserved_tokens' is distinct from '100' or r->>'token_limit' is distinct from '100'
 or r->>'access_granted' is distinct from 'false' then raise exception 'Trial status or grant mismatch'; end if;
end $$;
reset role;
update private.billing_trial_entitlements set trial_starts_at=now()-interval '15 days',trial_ends_at=now()-interval '1 day' where business_id='b0000000-0000-0000-0000-000000000041';
update private.billing_trial_claims set claimed_at=now()-interval '15 days' where business_id='b0000000-0000-0000-0000-000000000041';
set local role authenticated;
do $$ begin
 if public.inspect_workspace_billing_status('b0000000-0000-0000-0000-000000000041')->>'trial_status' is distinct from 'expired' then raise exception 'Expired trial diagnostic'; end if;
end $$;
reset role;
delete from auth.sessions where id='c0000000-0000-0000-0000-000000000041';
set local role authenticated;
do $$ begin
 begin
  perform public.inspect_workspace_billing_status('b0000000-0000-0000-0000-000000000041');
  raise exception 'Revoked session accepted' using errcode='XX000';
 exception when sqlstate '28000' then null; end;
end $$;
reset role;
rollback;
