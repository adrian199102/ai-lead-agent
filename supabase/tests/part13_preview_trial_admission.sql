-- Synthetic disposable replay; never seed a hosted policy.
begin;
insert into auth.users(id,email,email_confirmed_at) values('a0000000-0000-0000-0000-000000000031','scope-trial@example.invalid',now());
insert into public.businesses(id,name) values('b0000000-0000-0000-0000-000000000031','QA trial'),('b0000000-0000-0000-0000-000000000032','Other tenant');
insert into public.business_memberships(business_id,user_id,role) values('b0000000-0000-0000-0000-000000000031','a0000000-0000-0000-0000-000000000031','owner');
insert into private.billing_trial_entitlements(business_id,trial_starts_at,trial_ends_at) values('b0000000-0000-0000-0000-000000000031',now()-interval '1 hour',now()-interval '1 hour'+interval '336 hours');
insert into private.billing_trial_claims(owner_user_id,business_id,claimed_at) values('a0000000-0000-0000-0000-000000000031','b0000000-0000-0000-0000-000000000031',now()-interval '1 hour');
insert into public.website_chat_widgets(id,business_id,enabled) values('d0000000-0000-0000-0000-000000000031','b0000000-0000-0000-0000-000000000031',true),('d0000000-0000-0000-0000-000000000032','b0000000-0000-0000-0000-000000000032',true);
insert into public.website_chat_sessions(id,widget_id,business_id,token_hash,expires_at,contact_consent,preferred_contact_method,contact_detail,contact_consented_at)
values ('c0000000-0000-0000-0000-000000000031','d0000000-0000-0000-0000-000000000031','b0000000-0000-0000-0000-000000000031',repeat('a',64),now()+interval '1 hour',true,'email','scope-trial@example.invalid',now()),
       ('c0000000-0000-0000-0000-000000000032','d0000000-0000-0000-0000-000000000032','b0000000-0000-0000-0000-000000000032',repeat('b',64),now()+interval '1 hour',true,'email','scope-other@example.invalid',now());
insert into public.conversation_turns(business_id,session_id,event_key,payload_hash,lease_id,lease_expires_at)
values ('b0000000-0000-0000-0000-000000000031','c0000000-0000-0000-0000-000000000031','trial-turn-01',repeat('a',64),'e0000000-0000-0000-0000-000000000031',now()+interval '1 hour'),
       ('b0000000-0000-0000-0000-000000000032','c0000000-0000-0000-0000-000000000032','other-turn-01',repeat('b',64),'e0000000-0000-0000-0000-000000000032',now()+interval '1 hour');
do $$
declare b uuid:='b0000000-0000-0000-0000-000000000031'; l uuid:='e0000000-0000-0000-0000-000000000031'; o uuid:='e0000000-0000-0000-0000-000000000032';
begin
 if has_function_privilege('anon','public.reserve_preview_trial_ice_model_attempt(uuid,integer,uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.reserve_preview_trial_ice_model_attempt(uuid,integer,uuid)','EXECUTE')
 or not has_function_privilege('service_role','public.reserve_preview_trial_ice_model_attempt(uuid,integer,uuid)','EXECUTE') then raise exception 'Unexpected scoped RPC privilege'; end if;
 begin
  perform public.reserve_preview_trial_ice_model_attempt(l,50,b);
  raise exception 'Missing policy admitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 if exists(select 1 from public.conversation_turns where lease_id=l and ice_attempt_lease is not null) then raise exception 'Denied ICE reservation persisted'; end if;
 if (select ice_attempts from public.website_chat_sessions where id='c0000000-0000-0000-0000-000000000031')<>0 then raise exception 'Denied session budget persisted'; end if;
 if public.reserve_preview_trial_ice_model_attempt(o,50,b)->>'allow' is distinct from 'true' then raise exception 'Foreign tenant old admission changed'; end if;
 if exists(select 1 from private.billing_trial_usage_reservations where business_id='b0000000-0000-0000-0000-000000000032') then raise exception 'Foreign trial charge'; end if;
 insert into private.billing_trial_usage_policies(business_id,enabled,token_limit,model_call_limit) values(b,true,100,1);
 if public.reserve_preview_trial_ice_model_attempt(l,50,b)->>'allow' is distinct from 'true' then raise exception 'Trial admission failed'; end if;
 if public.reserve_preview_trial_ice_model_attempt(l,50,b)->>'allow' is distinct from 'false' then raise exception 'Duplicate model admitted'; end if;
 if (select count(*) from private.billing_trial_usage_reservations where business_id=b)<>1 then raise exception 'Duplicate trial charge'; end if;
end $$;
rollback;
