-- Candidate only: development sandbox evidence, NOT a paid entitlement.
begin;
create table private.billing_sandbox_initial_payment_evidence (
 attempt_id uuid primary key references private.billing_sandbox_checkout_attempts(id),
 business_id uuid not null unique references public.businesses(id),
 transaction_id text not null unique references private.billing_sandbox_checkout_attempts(transaction_id),
 subscription_id text not null unique check(subscription_id ~ '^sub_[a-z0-9]{26}$'),
 customer_id text not null unique check(customer_id ~ '^ctm_[a-z0-9]{26}$'),
 price_id text not null check(price_id ~ '^pri_[a-z0-9]{26}$'),
 first_event_id text not null unique references private.billing_sandbox_events(event_id),
 amount_minor integer not null check(amount_minor >= 2900),
 currency text not null check(currency='USD'),
 period_starts_at timestamptz not null,
 period_ends_at timestamptz not null,
 verified_at timestamptz not null default clock_timestamp(),
 check(period_ends_at > period_starts_at and period_ends_at <= period_starts_at+interval '32 days')
);
alter table private.billing_sandbox_initial_payment_evidence enable row level security;
revoke all on private.billing_sandbox_initial_payment_evidence from public,anon,authenticated,service_role;

-- Event and workspace linkage come exclusively from the platform ledger, never simulation or client data.
create function public.lookup_sandbox_initial_payment(p_event_id text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('event',jsonb_build_object('event_id',e.event_id,'event_type',e.event_type,'object_id',e.object_id),
 'attempt',jsonb_build_object('id',a.id,'business_id',a.business_id,'price_id',a.price_id,'transaction_id',a.transaction_id))
 from private.billing_sandbox_events e
 join private.billing_sandbox_checkout_attempts a on a.transaction_id=e.object_id
 join public.business_memberships m on m.business_id=a.business_id and m.user_id=a.owner_user_id and m.role='owner'
 where e.event_id=p_event_id and e.event_type='transaction.completed'
$$;

-- Accept verified evidence only from the trusted service. Re-derive business and
-- transaction linkage under lock. Does not settle refunds, renewals or grant model access.
create function public.record_sandbox_initial_payment_evidence(
 p_event_id text,p_attempt_id uuid,p_subscription_id text,p_customer_id text,
 p_price_id text,p_amount_minor integer,p_currency text,p_period_starts_at timestamptz,p_period_ends_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare a private.billing_sandbox_checkout_attempts%rowtype; t timestamptz:=clock_timestamp();
begin
 if p_subscription_id is null or p_subscription_id !~ '^sub_[a-z0-9]{26}$'
 or p_customer_id is null or p_customer_id !~ '^ctm_[a-z0-9]{26}$'
 or p_price_id is null or p_price_id !~ '^pri_[a-z0-9]{26}$'
 or p_amount_minor is null or p_amount_minor<2900 or p_currency is distinct from 'USD'
 or p_period_starts_at is null or p_period_ends_at is null
 or not isfinite(p_period_starts_at) or not isfinite(p_period_ends_at)
 or p_period_starts_at>t or p_period_ends_at<=t or p_period_ends_at>p_period_starts_at+interval '32 days'
 then return 'invalid'; end if;
 select ca.* into a from private.billing_sandbox_checkout_attempts ca where ca.id=p_attempt_id for update;
 if not found or a.transaction_id is null or a.price_id is distinct from p_price_id then return 'unlinked'; end if;
 if not exists(select 1 from private.billing_sandbox_events e where e.event_id=p_event_id and e.event_type='transaction.completed' and e.object_id=a.transaction_id for share)
 then return 'unlinked'; end if;
 if not exists(select 1 from public.business_memberships m where m.business_id=a.business_id and m.user_id=a.owner_user_id and m.role='owner' for share)
 then return 'unlinked'; end if;
 insert into private.billing_sandbox_initial_payment_evidence(attempt_id,business_id,transaction_id,subscription_id,customer_id,price_id,first_event_id,amount_minor,currency,period_starts_at,period_ends_at)
 values(a.id,a.business_id,a.transaction_id,p_subscription_id,p_customer_id,a.price_id,p_event_id,p_amount_minor,p_currency,p_period_starts_at,p_period_ends_at)
 on conflict do nothing;
 if found then return 'recorded'; end if;
 if exists(select 1 from private.billing_sandbox_initial_payment_evidence v where v.attempt_id=a.id and v.business_id=a.business_id
 and v.transaction_id=a.transaction_id and v.subscription_id=p_subscription_id and v.customer_id=p_customer_id
 and v.price_id=a.price_id and v.amount_minor=p_amount_minor and v.currency=p_currency
 and v.period_starts_at=p_period_starts_at and v.period_ends_at=p_period_ends_at) then return 'duplicate'; end if;
 return 'conflict';
end $$;
revoke all on function public.lookup_sandbox_initial_payment(text),public.record_sandbox_initial_payment_evidence(text,uuid,text,text,text,integer,text,timestamptz,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.lookup_sandbox_initial_payment(text),public.record_sandbox_initial_payment_evidence(text,uuid,text,text,text,integer,text,timestamptz,timestamptz) to service_role;
commit;
