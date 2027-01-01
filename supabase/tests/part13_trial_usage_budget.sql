-- Disposable database only. Synthetic usage policy is not a commercial limit.
begin;
insert into auth.users(id,email,email_confirmed_at) values('a0000000-0000-0000-0000-000000000011','budget-qa@example.invalid',now());
insert into auth.sessions(id,user_id,not_after) values('c0000000-0000-0000-0000-000000000011','a0000000-0000-0000-0000-000000000011',null);
insert into public.businesses(id,name) values('b0000000-0000-0000-0000-000000000011','Trial budget'),('b0000000-0000-0000-0000-000000000012','Foreign workspace');
insert into public.business_memberships(business_id,user_id,role) values('b0000000-0000-0000-0000-000000000011','a0000000-0000-0000-0000-000000000011','owner');
insert into private.billing_trial_entitlements(business_id,trial_starts_at,trial_ends_at) values('b0000000-0000-0000-0000-000000000011',now()-interval '1 hour',now()-interval '1 hour'+interval '336 hours');
insert into private.billing_trial_claims(owner_user_id,business_id,claimed_at) values('a0000000-0000-0000-0000-000000000011','b0000000-0000-0000-0000-000000000011',now()-interval '1 hour');
do $$
declare b uuid:='b0000000-0000-0000-0000-000000000011'; foreign_b uuid:='b0000000-0000-0000-0000-000000000012';
begin
 if has_table_privilege('service_role','private.billing_trial_usage_reservations','INSERT') or has_table_privilege('authenticated','private.billing_trial_usage_policies','SELECT')
 or has_function_privilege('service_role','private.reserve_trial_model_budget(uuid,text,text,integer)','EXECUTE')
 or has_function_privilege('anon','public.reserve_trial_ice_model_attempt(uuid,integer)','EXECUTE')
 or has_function_privilege('authenticated','public.reserve_trial_api_extraction(uuid,uuid,uuid,text,text,text,uuid,integer)','EXECUTE')
 or not has_function_privilege('service_role','public.reserve_trial_api_extraction(uuid,uuid,uuid,text,text,text,uuid,integer)','EXECUTE') then raise exception 'Unexpected budget privilege'; end if;
 if private.reserve_trial_model_budget(b,'ice','initial',1)<>'no_policy' or private.reserve_trial_model_budget(foreign_b,'ice','initial',1)<>'no_trial'
 or private.reserve_trial_model_budget(b,'ice','invalid',7001)<>'invalid' then raise exception 'Missing entitlement/policy not denied'; end if;
 -- Failed wrapper must roll back the prior API admission.
 begin
  perform public.reserve_trial_api_extraction(b,'a0000000-0000-0000-0000-000000000011','c0000000-0000-0000-0000-000000000011','qualify','budget-denied',repeat('a',64),null,10);
  raise exception 'Unexpected wrapper admission' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 if exists(select 1 from private.api_extraction_reservations where business_id=b and event_key='budget-denied') then raise exception 'Denied admission persisted'; end if;
 insert into private.billing_trial_usage_policies(business_id,enabled,token_limit,model_call_limit) values(b,false,100,3);
 if private.reserve_trial_model_budget(b,'ice','disabled',1)<>'no_policy' then raise exception 'Disabled policy admitted'; end if;
 update private.billing_trial_usage_policies set enabled=true where business_id=b;
 if private.reserve_trial_model_budget(b,'ice','stable-turn',40)<>'reserved' then raise exception 'First usage not reserved'; end if;
 if private.reserve_trial_model_budget(b,'ice','stable-turn',40)<>'duplicate' then raise exception 'Exact duplicate admitted'; end if;
 if private.reserve_trial_model_budget(b,'ice','stable-turn',1)<>'duplicate' then raise exception 'Conflicting duplicate admitted'; end if;
 if private.reserve_trial_model_budget(b,'inbound','large',61)<>'limit' then raise exception 'Shared token ceiling bypass'; end if;
 if public.reserve_trial_api_extraction(b,'a0000000-0000-0000-0000-000000000011','c0000000-0000-0000-0000-000000000011','qualify','budget-ok',repeat('b',64),null,50)<>'reserved' then raise exception 'API admission failed'; end if;
 if private.reserve_trial_model_budget(b,'inbound','third',1)<>'reserved' then raise exception 'Third call failed'; end if;
 if private.reserve_trial_model_budget(b,'ice','fourth',1)<>'limit' then raise exception 'Call ceiling failed'; end if;
 if (select count(*) from private.billing_trial_usage_reservations where business_id=b)<>3 or (select sum(reserved_tokens) from private.billing_trial_usage_reservations where business_id=b)<>91 then raise exception 'Usage ledger mismatch'; end if;
 if not exists(select 1 from private.billing_trial_usage_policies where business_id=b and reserved_tokens=91 and reserved_calls=3) then raise exception 'Usage counter mismatch'; end if;
 update private.billing_trial_entitlements set trial_starts_at=now()-interval '15 days',trial_ends_at=now()-interval '1 day' where business_id=b;
 if private.reserve_trial_model_budget(b,'ice','expired',1)<>'expired' then raise exception 'Expired trial admitted'; end if;
end $$;
rollback;
