-- Disposable workflow only. Verify durable state after independent concurrent psql sessions.
begin;
do $$
declare a uuid:='b0000000-0000-0000-0000-000000000071'; b uuid:='b0000000-0000-0000-0000-000000000072';
 c uuid:='b0000000-0000-0000-0000-000000000073'; d uuid:='b0000000-0000-0000-0000-000000000074';
 e uuid:='b0000000-0000-0000-0000-000000000075'; f uuid:='b0000000-0000-0000-0000-000000000076';
begin
 if not exists(select 1 from private.billing_trial_usage_policies where business_id=a and reserved_tokens=50 and reserved_calls=2 and not usage_hold)
 or (select count(*) from private.billing_trial_usage_reservations where business_id=a)<>2
 or (select count(*) from private.billing_trial_usage_receipts where business_id=a)<>1 then raise exception 'Cross-source pending reservation invariant'; end if;
 if not exists(select 1 from private.billing_trial_usage_policies where business_id=b and reserved_tokens=20 and reserved_calls=1 and usage_hold)
 or (select count(*) from private.billing_trial_usage_reservations where business_id=b)<>1
 or not exists(select 1 from private.billing_trial_usage_receipts where business_id=b and source='qualify' and work_key='first' and actual_tokens=21 and disposition='overrun') then raise exception 'Overrun race invariant'; end if;
 if not exists(select 1 from private.billing_trial_usage_policies where business_id=c and reserved_tokens=20 and reserved_calls=1 and usage_hold)
 or not exists(select 1 from private.billing_trial_usage_receipts where business_id=c and source='qualify' and work_key='first' and actual_tokens=10 and disposition='within_reservation')
 or (select count(*) from private.billing_trial_usage_receipts where business_id=c)<>1 then raise exception 'Conflict overwrote immutable receipt'; end if;
 if private.reserve_trial_model_budget(c,'ice','after-conflict',1) is distinct from 'usage_review_required' then raise exception 'Conflict hold bypass'; end if;
 if not exists(select 1 from private.billing_trial_usage_policies where business_id=d and reserved_tokens=20 and reserved_calls=1 and not usage_hold)
 or not exists(select 1 from private.billing_trial_usage_receipts where business_id=d and source='qualify' and work_key='first' and actual_tokens=10) then raise exception 'Foreign tenant changed'; end if;
 if private.reserve_trial_model_budget(d,'inbound','independent',10) is distinct from 'reserved' then raise exception 'Foreign tenant blocked'; end if;
 if public.record_trial_api_usage(d,'inbound','independent',10) is distinct from 'within_reservation' then raise exception 'Foreign tenant receipt blocked'; end if;
 if not exists(select 1 from private.billing_trial_usage_policies where business_id=e and reserved_tokens=100 and reserved_calls=1 and not usage_hold)
 or (select count(*) from private.billing_trial_usage_reservations where business_id=e)<>1 then raise exception 'Denied eligibility changed counters'; end if;
 if not exists(select 1 from private.billing_trial_usage_policies where business_id=f and reserved_tokens=10 and reserved_calls=1 and not usage_hold)
 or (select count(*) from private.billing_trial_usage_reservations where business_id=f)<>1 then raise exception 'Denied call changed counters'; end if;
 -- A held workspace must not persist a new underlying API admission.
 begin
  perform public.reserve_trial_api_extraction(b,'a0000000-0000-0000-0000-000000000072','c0000000-0000-0000-0000-000000000072','qualify','overrun-denied',repeat('b',64),null,1);
  raise exception 'Held API attempt admitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 if exists(select 1 from private.api_extraction_reservations where business_id=b and event_key in ('pending-denied','overrun-denied')) then raise exception 'Denied API admission persisted'; end if;
end $$;
-- Owner diagnostic distinguishes pending/hold, independent and exhausted;
-- neither trial evidence nor usage status ever grants access.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
do $$
declare n integer; r jsonb; expected text;
begin
 for n in 71..76 loop
  perform set_config('request.jwt.claim.sub','a0000000-0000-0000-0000-0000000000'||n,true);
  perform set_config('request.jwt.claims',jsonb_build_object('session_id','c0000000-0000-0000-0000-0000000000'||n)::text,true);
  r:=public.inspect_workspace_billing_status(('b0000000-0000-0000-0000-0000000000'||n)::uuid);
  expected:=case when n<=73 then 'usage_review_required' when n=74 then 'configured' else 'exhausted' end;
  if r->>'budget_status' is distinct from expected or r->>'access_granted' is distinct from 'false'
  or r->>'sandbox_payment_status' is distinct from 'no_payment' or r->>'trial_status' is distinct from 'trialing' then raise exception 'Diagnostic mismatch for synthetic case %',n; end if;
 end loop;
end $$;
reset role;
rollback;
