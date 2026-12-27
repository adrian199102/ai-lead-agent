-- Disposable database only.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('a0000000-0000-0000-0000-000000000051','receipt-a@example.invalid',now()),
 ('a0000000-0000-0000-0000-000000000052','receipt-b@example.invalid',now()),
 ('a0000000-0000-0000-0000-000000000053','receipt-c@example.invalid',now());
insert into public.businesses(id,name) values
 ('b0000000-0000-0000-0000-000000000051','Receipt A'),('b0000000-0000-0000-0000-000000000052','Receipt B'),('b0000000-0000-0000-0000-000000000053','Receipt C');
insert into private.billing_trial_entitlements(business_id,trial_starts_at,trial_ends_at)
select id,now()-interval '1 hour',now()-interval '1 hour'+interval '336 hours' from public.businesses where id in
 ('b0000000-0000-0000-0000-000000000051','b0000000-0000-0000-0000-000000000052','b0000000-0000-0000-0000-000000000053');
insert into private.billing_trial_claims(owner_user_id,business_id,claimed_at) values
 ('a0000000-0000-0000-0000-000000000051','b0000000-0000-0000-0000-000000000051',now()-interval '1 hour'),
 ('a0000000-0000-0000-0000-000000000052','b0000000-0000-0000-0000-000000000052',now()-interval '1 hour'),
 ('a0000000-0000-0000-0000-000000000053','b0000000-0000-0000-0000-000000000053',now()-interval '1 hour');
insert into private.billing_trial_usage_policies(business_id,enabled,token_limit,model_call_limit)
select business_id,true,100,5 from private.billing_trial_entitlements where business_id in
 ('b0000000-0000-0000-0000-000000000051','b0000000-0000-0000-0000-000000000052','b0000000-0000-0000-0000-000000000053');
do $$
declare a uuid:='b0000000-0000-0000-0000-000000000051'; b uuid:='b0000000-0000-0000-0000-000000000052'; c uuid:='b0000000-0000-0000-0000-000000000053';
begin
 if has_function_privilege('anon','public.record_trial_api_usage(uuid,text,text,bigint)','EXECUTE')
 or has_function_privilege('authenticated','public.record_preview_trial_ice_usage(uuid,uuid,bigint)','EXECUTE')
 or not has_function_privilege('service_role','public.record_trial_api_usage(uuid,text,text,bigint)','EXECUTE')
 or has_function_privilege('service_role','private.record_trial_usage_receipt(uuid,text,text,bigint)','EXECUTE')
 or has_table_privilege('service_role','private.billing_trial_usage_receipts','INSERT') then raise exception 'Unexpected receipt privileges'; end if;
 if public.record_trial_api_usage(a,'qualify','missing',2)<>'unlinked' then raise exception 'Unlinked receipt accepted'; end if;
 if private.reserve_trial_model_budget(a,'qualify','first',20)<>'reserved' then raise exception 'First reservation'; end if;
 if private.reserve_trial_model_budget(a,'ice','parallel',1)<>'usage_review_required' then raise exception 'Pending receipt bypass'; end if;
 if public.record_trial_api_usage(a,'qualify','first',10)<>'within_reservation' then raise exception 'Receipt rejected'; end if;
 if public.record_trial_api_usage(a,'qualify','first',10)<>'duplicate' then raise exception 'Duplicate receipt'; end if;
 if private.reserve_trial_model_budget(a,'inbound','second',20)<>'reserved' then raise exception 'Next reservation denied'; end if;
 if public.record_trial_api_usage(a,'inbound','second',null)<>'unknown' then raise exception 'Unknown receipt missing'; end if;
 if private.reserve_trial_model_budget(a,'ice','third',1)<>'usage_review_required' then raise exception 'Unknown receipt did not hold'; end if;
 if private.reserve_trial_model_budget(b,'qualify','first',10)<>'reserved' then raise exception 'Overrun reservation missing'; end if;
 if public.record_trial_api_usage(b,'qualify','first',11)<>'overrun' then raise exception 'Overrun missing'; end if;
 if private.reserve_trial_model_budget(b,'inbound','next',1)<>'usage_review_required' then raise exception 'Overrun did not hold'; end if;
 if private.reserve_trial_model_budget(c,'qualify','first',20)<>'reserved' then raise exception 'Third tenant reservation failed'; end if;
 if public.record_trial_api_usage(c,'qualify','first',15)<>'within_reservation' then raise exception 'Third tenant receipt failed'; end if;
 if public.record_trial_api_usage(c,'qualify','first',16)<>'conflict' then raise exception 'Conflicting receipt accepted'; end if;
 if private.reserve_trial_model_budget(c,'ice','next',1)<>'usage_review_required' then raise exception 'Conflict did not hold'; end if;
 if not exists(select 1 from private.billing_trial_usage_policies where business_id=a and reserved_tokens=40 and reserved_calls=2 and usage_hold) then raise exception 'Reservation counters changed'; end if;
 if (select count(*) from private.billing_trial_usage_receipts where business_id=a)<>2 then raise exception 'Duplicate receipt persisted'; end if;
end $$;
rollback;
