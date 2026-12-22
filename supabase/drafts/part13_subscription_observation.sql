-- Candidate only. Sandbox subscription observation, never an access entitlement.
begin;
create table private.billing_sandbox_subscription_state (
 subscription_id text primary key references private.billing_sandbox_initial_payment_evidence(subscription_id),
 business_id uuid not null unique references public.businesses(id),
 source_event_id text not null unique references private.billing_sandbox_events(event_id),
 provider_status text not null check(provider_status in ('active','past_due','paused','canceled','trialing')),
 provider_updated_at timestamptz not null check(isfinite(provider_updated_at)),
 period_starts_at timestamptz,
 period_ends_at timestamptz,
 scheduled_action text check(scheduled_action in ('cancel','pause','resume')),
 scheduled_effective_at timestamptz,
 observed_at timestamptz not null default clock_timestamp(),
 check ((period_starts_at is null)=(period_ends_at is null)),
 check (period_starts_at is null or (isfinite(period_starts_at) and isfinite(period_ends_at) and period_ends_at>period_starts_at and period_ends_at<=period_starts_at+interval '32 days')),
 check (provider_status<>'active' or period_starts_at is not null),
 check ((scheduled_action is null)=(scheduled_effective_at is null)),
 check (scheduled_effective_at is null or isfinite(scheduled_effective_at))
);
alter table private.billing_sandbox_subscription_state enable row level security;
revoke all on private.billing_sandbox_subscription_state from public,anon,authenticated,service_role;

-- Only a signed platform subscription event for an already verified checkout
-- identifies the subscription. No simulation, client workspace or contact data.
create function public.lookup_sandbox_subscription_observation(p_event_id text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('event_id',e.event_id,'subscription_id',v.subscription_id,
 'business_id',v.business_id,'attempt_id',v.attempt_id,'customer_id',v.customer_id,'price_id',v.price_id)
 from private.billing_sandbox_events e
 join private.billing_sandbox_initial_payment_evidence v on v.subscription_id=e.object_id
 where e.event_id=p_event_id and e.event_type in ('subscription.created','subscription.activated','subscription.updated','subscription.past_due','subscription.paused','subscription.resumed','subscription.canceled','subscription.trialing')
$$;

-- Called only by a trusted service after authoritative sandbox GET. Lock the
-- evidence row before reading/updating the projection to serialize observations.
-- A newer billing period is an observation only; it never proves renewal payment.
create function public.record_sandbox_subscription_observation(
 p_event_id text,p_business_id uuid,p_subscription_id text,p_customer_id text,p_price_id text,
 p_status text,p_provider_updated_at timestamptz,p_period_starts_at timestamptz,p_period_ends_at timestamptz,
 p_scheduled_action text,p_scheduled_effective_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare v private.billing_sandbox_initial_payment_evidence%rowtype; s private.billing_sandbox_subscription_state%rowtype;
begin
 if p_business_id is null or p_subscription_id is null or p_customer_id is null or p_price_id is null
 or p_status is null or p_status not in ('active','past_due','paused','canceled','trialing')
 or p_provider_updated_at is null or not isfinite(p_provider_updated_at) or p_provider_updated_at>clock_timestamp()+interval '5 minutes'
 or (p_period_starts_at is null)<>(p_period_ends_at is null)
 or (p_status='active' and p_period_starts_at is null)
 or (p_period_starts_at is not null and (not isfinite(p_period_starts_at) or not isfinite(p_period_ends_at) or p_period_ends_at<=p_period_starts_at or p_period_ends_at>p_period_starts_at+interval '32 days'))
 or (p_scheduled_action is null)<>(p_scheduled_effective_at is null)
 or (p_scheduled_action is not null and p_scheduled_action not in ('cancel','pause','resume'))
 or (p_scheduled_effective_at is not null and not isfinite(p_scheduled_effective_at))
 then return 'invalid'; end if;
 select * into v from private.billing_sandbox_initial_payment_evidence where subscription_id=p_subscription_id for update;
 if not found or v.business_id is distinct from p_business_id or v.customer_id is distinct from p_customer_id or v.price_id is distinct from p_price_id then return 'unlinked'; end if;
 if not exists(select 1 from private.billing_sandbox_events e where e.event_id=p_event_id and e.object_id=v.subscription_id
 and e.event_type in ('subscription.created','subscription.activated','subscription.updated','subscription.past_due','subscription.paused','subscription.resumed','subscription.canceled','subscription.trialing') for share) then return 'unlinked'; end if;
 select * into s from private.billing_sandbox_subscription_state where subscription_id=v.subscription_id;
 if found then
  if p_provider_updated_at<s.provider_updated_at then return 'stale'; end if;
  if p_provider_updated_at=s.provider_updated_at then
   if (s.provider_status,s.period_starts_at,s.period_ends_at,s.scheduled_action,s.scheduled_effective_at)
      is not distinct from (p_status,p_period_starts_at,p_period_ends_at,p_scheduled_action,p_scheduled_effective_at)
   then return 'duplicate'; end if;
   return 'conflict';
  end if;
  if s.provider_status='canceled' and p_status<>'canceled' then return 'conflict'; end if;
  update private.billing_sandbox_subscription_state set source_event_id=p_event_id,provider_status=p_status,
   provider_updated_at=p_provider_updated_at,period_starts_at=p_period_starts_at,period_ends_at=p_period_ends_at,
   scheduled_action=p_scheduled_action,scheduled_effective_at=p_scheduled_effective_at,observed_at=clock_timestamp()
   where subscription_id=v.subscription_id;
  return 'updated';
 end if;
 insert into private.billing_sandbox_subscription_state(subscription_id,business_id,source_event_id,provider_status,provider_updated_at,period_starts_at,period_ends_at,scheduled_action,scheduled_effective_at)
 values(v.subscription_id,v.business_id,p_event_id,p_status,p_provider_updated_at,p_period_starts_at,p_period_ends_at,p_scheduled_action,p_scheduled_effective_at);
 return 'recorded';
end $$;
revoke all on function public.lookup_sandbox_subscription_observation(text),public.record_sandbox_subscription_observation(text,uuid,text,text,text,text,timestamptz,timestamptz,timestamptz,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.lookup_sandbox_subscription_observation(text),public.record_sandbox_subscription_observation(text,uuid,text,text,text,text,timestamptz,timestamptz,timestamptz,text,timestamptz) to service_role;
commit;
