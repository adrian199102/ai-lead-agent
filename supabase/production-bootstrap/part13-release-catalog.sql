-- CI clean database only. No production execution or risk waiver.
-- Exact security-advisor inventory reviewed on development 2026-12-30.
begin read only;
do $$
declare r record; n bigint; actual integer;
begin
 if exists(select 1 from auth.users) or exists(select 1 from auth.sessions) then raise exception 'Auth fixture unexpectedly present'; end if;
 if (select count(*) from pg_class c join pg_namespace ns on ns.oid=c.relnamespace where ns.nspname='public' and c.relkind in ('r','p'))<>23
 or (select count(*) from pg_class c join pg_namespace ns on ns.oid=c.relnamespace where ns.nspname='private' and c.relkind in ('r','p'))<>14 then raise exception 'Application table inventory mismatch'; end if;
 for r in select ns.nspname,c.relname,c.relrowsecurity from pg_class c join pg_namespace ns on ns.oid=c.relnamespace where ns.nspname in ('public','private') and c.relkind in ('r','p') loop
  if not r.relrowsecurity then raise exception 'RLS missing: %.%',r.nspname,r.relname; end if;
  execute format('select count(*) from %I.%I',r.nspname,r.relname) into n;
  if n<>0 then raise exception 'Unexpected clean-replay rows: %.%',r.nspname,r.relname; end if;
 end loop;

 -- Match the entire authenticated SECURITY DEFINER surface, not just a count.
 for r in with expected(signature,service_execute) as (values
  ('accept_workspace_invitation(p_invitation_id uuid)',true),
  ('create_business_workspace(p_name text)',true),
  ('inspect_workspace_billing_status(p_business_id uuid)',false),
  ('invite_workspace_member(p_business_id uuid, p_email text, p_role text)',true),
  ('list_business_knowledge(p_business_id uuid)',true),
  ('list_ice_monitoring(p_business_id uuid)',true),
  ('list_sales_decision_monitoring(p_business_id uuid)',true),
  ('list_workspace_members(p_business_id uuid)',true),
  ('manage_human_follow_up(p_business_id uuid, p_lead_id uuid, p_action text, p_question text, p_response text, p_assigned_to uuid, p_due_at timestamp with time zone)',true),
  ('remove_workspace_member(p_business_id uuid, p_user_id uuid)',true),
  ('save_business_knowledge(p_business_id uuid, p_id uuid, p_category text, p_title text, p_content text, p_active boolean)',true),
  ('set_business_currency(p_business_id uuid, p_currency_code text)',true),
  ('set_business_qualification_rules(p_business_id uuid, p_required_fields text[])',true),
  ('set_widget_allowed_origins(p_business_id uuid, p_origins text[])',false),
  ('start_billing_trial(p_business_id uuid)',false),
  ('submit_qualification_review(p_business_id uuid, p_lead_id uuid, p_action text, p_note text)',true),
  ('update_workspace_member_role(p_business_id uuid, p_user_id uuid, p_role text)',true)
 ), observed as (
  select p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' signature,
   has_function_privilege('service_role',p.oid,'EXECUTE') service_execute,
   not has_function_privilege('anon',p.oid,'EXECUTE')
    and coalesce('search_path=""'=any(p.proconfig),false)
    and position('auth.uid()' in p.prosrc)>0
    and position('has_active_user_session' in p.prosrc)>0 safe_shape
  from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
  where ns.nspname='public' and p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE')
 )
 select coalesce(e.signature,o.signature) signature from expected e full join observed o using(signature)
 where e.signature is null or o.signature is null or o.service_execute is distinct from e.service_execute or o.safe_shape is distinct from true
 loop raise exception 'Authenticated definer surface mismatch: %',r.signature; end loop;

 -- All Part 13 public wrappers: exactly two authenticated-only owner RPCs,
 -- all remaining wrappers service-only; no anonymous access or search-path drift.
 for r in with expected(signature,authenticated_execute,service_execute) as (values
  ('begin_sandbox_checkout(p_business_id uuid, p_user_id uuid, p_session_id uuid, p_price_id text)',false,true),
  ('bind_sandbox_checkout(p_attempt_id uuid, p_transaction_id text, p_user_id uuid, p_session_id uuid)',false,true),
  ('inspect_sandbox_payment_coverage(p_business_id uuid)',false,true),
  ('inspect_workspace_billing_status(p_business_id uuid)',true,false),
  ('lookup_sandbox_adjustment_review(p_event_id text, p_business_id uuid)',false,true),
  ('lookup_sandbox_checkout_resume(p_business_id uuid, p_user_id uuid, p_session_id uuid)',false,true),
  ('lookup_sandbox_initial_payment(p_event_id text)',false,true),
  ('lookup_sandbox_portal_customer(p_business_id uuid, p_user_id uuid, p_session_id uuid)',false,true),
  ('lookup_sandbox_renewal_event(p_event_id text, p_business_id uuid)',false,true),
  ('lookup_sandbox_subscription_observation(p_event_id text)',false,true),
  ('record_preview_trial_ice_usage(p_lease_id uuid, p_qa_business_id uuid, p_actual_tokens bigint)',false,true),
  ('record_sandbox_adjustment_review(p_event_id text, p_business_id uuid, p_transaction_id text, p_subscription_id text, p_customer_id text, p_checked_at timestamp with time zone, p_adjustments jsonb)',false,true),
  ('record_sandbox_billing_event(p_event_id text, p_event_type text, p_occurred_at timestamp with time zone, p_object_id text)',false,true),
  ('record_sandbox_billing_simulation_event(p_event_id text, p_event_type text, p_occurred_at timestamp with time zone, p_object_id text)',false,true),
  ('record_sandbox_initial_payment_evidence(p_event_id text, p_attempt_id uuid, p_subscription_id text, p_customer_id text, p_price_id text, p_amount_minor integer, p_currency text, p_period_starts_at timestamp with time zone, p_period_ends_at timestamp with time zone)',false,true),
  ('record_sandbox_renewal_evidence(p_event_id text, p_business_id uuid, p_transaction_id text, p_subscription_id text, p_customer_id text, p_price_id text, p_amount_minor integer, p_currency text, p_period_starts_at timestamp with time zone, p_period_ends_at timestamp with time zone)',false,true),
  ('record_sandbox_subscription_observation(p_event_id text, p_business_id uuid, p_subscription_id text, p_customer_id text, p_price_id text, p_status text, p_provider_updated_at timestamp with time zone, p_period_starts_at timestamp with time zone, p_period_ends_at timestamp with time zone, p_scheduled_action text, p_scheduled_effective_at timestamp with time zone)',false,true),
  ('record_trial_api_usage(p_business_id uuid, p_source text, p_work_key text, p_actual_tokens bigint)',false,true),
  ('reserve_preview_trial_ice_model_attempt(p_lease_id uuid, p_tokens integer, p_qa_business_id uuid)',false,true),
  ('reserve_trial_api_extraction(p_business_id uuid, p_user_id uuid, p_session_id uuid, p_operation text, p_event_key text, p_payload_hash text, p_lead_id uuid, p_tokens integer)',false,true),
  ('reserve_trial_ice_model_attempt(p_lease_id uuid, p_tokens integer)',false,true),
  ('start_billing_trial(p_business_id uuid)',true,false)
 ), observed as (
  select p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' signature,
   has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated_execute,
   has_function_privilege('service_role',p.oid,'EXECUTE') service_execute,
   p.prosecdef and not has_function_privilege('anon',p.oid,'EXECUTE')
    and coalesce('search_path=""'=any(p.proconfig),false) safe_shape
  from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
  where ns.nspname='public' and (p.proname like '%sandbox%' or p.proname like '%trial%' or p.proname like '%billing%')
 )
 select coalesce(e.signature,o.signature) signature from expected e full join observed o using(signature)
 where e.signature is null or o.signature is null or o.authenticated_execute is distinct from e.authenticated_execute
 or o.service_execute is distinct from e.service_execute or o.safe_shape is distinct from true
 loop raise exception 'Part 13 wrapper ACL mismatch: %',r.signature; end loop;

 -- Reviewed deny-by-default inventory. Including column-level grants prevents
 -- a table ACL-only check from missing column grants. Billing writes remain RPC-only.
 for r in with expected(qualified_name) as (values
  ('private.api_extraction_reservations'),
  ('private.billing_sandbox_adjustment_reviews'),
  ('private.billing_sandbox_checkout_attempts'),
  ('private.billing_sandbox_events'),
  ('private.billing_sandbox_initial_payment_evidence'),
  ('private.billing_sandbox_renewal_evidence'),
  ('private.billing_sandbox_simulation_events'),
  ('private.billing_sandbox_subscription_state'),
  ('private.billing_trial_claims'),
  ('private.billing_trial_entitlements'),
  ('private.billing_trial_usage_policies'),
  ('private.billing_trial_usage_receipts'),
  ('private.billing_trial_usage_reservations'),
  ('private.widget_allowed_origins'),
  ('public.business_knowledge'),
  ('public.conversation_turns'),
  ('public.inbound_events'),
  ('public.lead_message_events'),
  ('public.lead_outbound_replies'),
  ('public.password_reset_requests'),
  ('public.self_service_recovery_limits'),
  ('public.website_chat_sessions')
 ), observed as (
  select ns.nspname||'.'||c.relname qualified_name,
   not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
   and not has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
   and not has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
   and not has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
   and (not (ns.nspname='private' and c.relname like 'billing_%') or
     (not has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     and not has_any_column_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) safe_acl
  from pg_class c join pg_namespace ns on ns.oid=c.relnamespace
  where ns.nspname in ('public','private') and c.relkind in ('r','p') and c.relrowsecurity
  and not exists(select 1 from pg_policy p where p.polrelid=c.oid)
 )
 select coalesce(e.qualified_name,o.qualified_name) qualified_name from expected e full join observed o using(qualified_name)
 where e.qualified_name is null or o.qualified_name is null or o.safe_acl is distinct from true
 loop raise exception 'Deny-by-default table mismatch: %',r.qualified_name; end loop;
 -- Private billing helpers must remain inaccessible to all client/service roles.
 if exists(select 1 from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
  where ns.nspname='private' and p.proname in ('reserve_trial_model_budget','record_trial_usage_receipt')
  and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE') or has_function_privilege('service_role',p.oid,'EXECUTE'))) then raise exception 'Private billing helper exposed'; end if;
 select count(*) into actual from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace where ns.nspname='private' and p.proname in ('reserve_trial_model_budget','record_trial_usage_receipt');
 if actual<>2 then raise exception 'Private billing helper missing'; end if;
 raise notice 'Clean schema-only replay: 17 authenticated definer signatures, 22 Part 13 public RPCs, 22 deny-by-default tables, empty user/application data verified';
end $$;
rollback;
