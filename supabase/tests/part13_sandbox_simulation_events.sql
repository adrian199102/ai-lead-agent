begin;
do $$
declare e text:='ntfsimevt_'||repeat('a',26); t text:='txn_'||repeat('b',26); ts timestamptz:=now();
begin
 if has_function_privilege('anon','public.record_sandbox_billing_simulation_event(text,text,timestamptz,text)','execute') or has_function_privilege('authenticated','public.record_sandbox_billing_simulation_event(text,text,timestamptz,text)','execute') or not has_function_privilege('service_role','public.record_sandbox_billing_simulation_event(text,text,timestamptz,text)','execute') or has_table_privilege('service_role','private.billing_sandbox_simulation_events','INSERT') then raise exception 'Unexpected grants'; end if;
 if public.record_sandbox_billing_simulation_event(e,'transaction.completed',ts,t) is distinct from 'recorded' then raise exception 'Simulation receipt failed'; end if;
 if public.record_sandbox_billing_simulation_event(e,'transaction.completed',ts,t) is distinct from 'duplicate' then raise exception 'Simulation duplicate failed'; end if;
 if public.record_sandbox_billing_simulation_event(e,'transaction.canceled',ts,t) is distinct from 'conflict' then raise exception 'Simulation conflict failed'; end if;
 begin
  perform public.record_sandbox_billing_event(e,'transaction.completed',ts,t);
  raise exception 'Simulation entered platform inbox';
 exception when check_violation then null; end;
 begin
  perform public.record_sandbox_billing_simulation_event('evt_'||repeat('c',26),'transaction.completed',ts,t);
  raise exception 'Platform event entered simulation inbox';
 exception when check_violation then null; end;
 if (select count(*) from private.billing_sandbox_events)<>0 or (select count(*) from private.billing_sandbox_simulation_events)<>1 or (select count(*) from private.billing_trial_entitlements)<>0 then raise exception 'Inbox separation failed'; end if;
end $$;
rollback;
