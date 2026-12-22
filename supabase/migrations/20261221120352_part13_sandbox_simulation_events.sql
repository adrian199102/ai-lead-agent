-- Development simulation receipts only; never consumed by settlement or entitlement.
begin;
create table private.billing_sandbox_simulation_events (
 event_id text primary key check(event_id ~ '^ntfsimevt_[a-z0-9]{26}$'),
 event_type text not null check(event_type in ('transaction.completed','transaction.payment_failed','transaction.past_due','transaction.canceled','subscription.created','subscription.activated','subscription.updated','subscription.past_due','subscription.paused','subscription.resumed','subscription.canceled','subscription.trialing','adjustment.created','adjustment.updated')),
 occurred_at timestamptz not null,
 object_id text not null check (
 (event_type like 'transaction.%' and object_id ~ '^txn_[a-z0-9]{26}$') or
 (event_type like 'subscription.%' and object_id ~ '^sub_[a-z0-9]{26}$') or
 (event_type like 'adjustment.%' and object_id ~ '^adj_[a-z0-9]{26}$')),
 received_at timestamptz not null default clock_timestamp()
);
alter table private.billing_sandbox_simulation_events enable row level security;
revoke all on private.billing_sandbox_simulation_events from public,anon,authenticated,service_role;
create function public.record_sandbox_billing_simulation_event(p_event_id text,p_event_type text,p_occurred_at timestamptz,p_object_id text)
returns text language plpgsql security definer set search_path='' as $$
begin
 insert into private.billing_sandbox_simulation_events(event_id,event_type,occurred_at,object_id)
 values(p_event_id,p_event_type,p_occurred_at,p_object_id) on conflict(event_id) do nothing;
 if found then return 'recorded'; end if;
 if exists(select 1 from private.billing_sandbox_simulation_events where event_id=p_event_id and event_type=p_event_type and occurred_at=p_occurred_at and object_id=p_object_id) then return 'duplicate'; end if;
 return 'conflict';
end $$;
revoke all on function public.record_sandbox_billing_simulation_event(text,text,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.record_sandbox_billing_simulation_event(text,text,timestamptz,text) to service_role;
commit;
