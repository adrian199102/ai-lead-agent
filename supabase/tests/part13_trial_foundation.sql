-- Disposable CI only. Roll back synthetic fixture rows.
begin;
insert into auth.users(id,email,email_confirmed_at) values
('a0000000-0000-0000-0000-000000000001','trial-a@example.invalid',now()),
('a0000000-0000-0000-0000-000000000002','trial-b@example.invalid',now());
insert into public.businesses(id,name) values
('b0000000-0000-0000-0000-000000000001','Trial A'),
('b0000000-0000-0000-0000-000000000002','Trial A second'),
('b0000000-0000-0000-0000-000000000003','Trial B');
insert into public.business_memberships(business_id,user_id,role) values
('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','owner'),
('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000001','owner'),
('b0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000002','owner');
insert into auth.sessions(id,user_id,not_after) values
('c0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',null);
do $$
begin
 if has_function_privilege('anon','public.start_billing_trial(uuid)','EXECUTE')
 or has_function_privilege('service_role','public.start_billing_trial(uuid)','EXECUTE')
 or has_table_privilege('authenticated','private.billing_trial_claims','SELECT')
 or has_table_privilege('authenticated','private.billing_trial_entitlements','INSERT') then
   raise exception 'Unexpected billing privilege';
 end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claims','{"session_id":"c0000000-0000-0000-0000-000000000001"}',true);
do $$
declare first_trial jsonb; retry_trial jsonb;
begin
 first_trial:=public.start_billing_trial('b0000000-0000-0000-0000-000000000001');
 retry_trial:=public.start_billing_trial('b0000000-0000-0000-0000-000000000001');
 if first_trial->>'status' is distinct from 'trialing' or first_trial is distinct from retry_trial
 or (first_trial->>'trial_ends_at')::timestamptz-(first_trial->>'trial_starts_at')::timestamptz<>interval '336 hours' then
   raise exception 'Trial date or retry invariant failed';
 end if;
 begin
   perform public.start_billing_trial('b0000000-0000-0000-0000-000000000002');
   raise exception 'Second workspace trial unexpectedly granted';
 exception when sqlstate '42501' then null; end;
 begin
   perform public.start_billing_trial('b0000000-0000-0000-0000-000000000003');
   raise exception 'Foreign workspace trial unexpectedly granted';
 exception when sqlstate '42501' then null; end;
end $$;
reset role;
update private.billing_trial_entitlements set trial_starts_at=now()-interval '15 days',trial_ends_at=now()-interval '1 day' where business_id='b0000000-0000-0000-0000-000000000001';
set local role authenticated;
do $$
begin
 if public.start_billing_trial('b0000000-0000-0000-0000-000000000001')->>'status' is distinct from 'expired' then
   raise exception 'Expired trial reactivated';
 end if;
end $$;
reset role;
delete from auth.sessions where id='c0000000-0000-0000-0000-000000000001';
set local role authenticated;
do $$
begin
 begin
   perform public.start_billing_trial('b0000000-0000-0000-0000-000000000001');
   raise exception 'Revoked session accepted';
 exception when sqlstate '28000' then null; end;
end $$;
reset role;
do $$
begin
 if (select count(*) from private.billing_trial_claims)<>1 or
    (select count(*) from private.billing_trial_entitlements)<>1 then
   raise exception 'Trial record count mismatch';
 end if;
end $$;
rollback;
