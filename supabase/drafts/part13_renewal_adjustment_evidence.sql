-- Candidate only. Sandbox renewal and adjustment evidence; diagnostic NEVER grants access.
begin;
create table private.billing_sandbox_renewal_evidence (
 transaction_id text primary key check(transaction_id ~ '^txn_[a-z0-9]{26}$'),
 subscription_id text not null references private.billing_sandbox_initial_payment_evidence(subscription_id),
 source_event_id text not null unique references private.billing_sandbox_events(event_id),
 amount_minor integer not null check(amount_minor>=2900),
 currency text not null check(currency='USD'),
 period_starts_at timestamptz not null,
 period_ends_at timestamptz not null,
 verified_at timestamptz not null default clock_timestamp(),
 unique(subscription_id,period_starts_at),
 check(isfinite(period_starts_at) and isfinite(period_ends_at) and period_ends_at>period_starts_at and period_ends_at<=period_starts_at+interval '32 days')
);
create table private.billing_sandbox_adjustment_reviews (
 transaction_id text primary key check(transaction_id ~ '^txn_[a-z0-9]{26}$'),
 subscription_id text not null references private.billing_sandbox_initial_payment_evidence(subscription_id),
 source_event_id text not null references private.billing_sandbox_events(event_id),
 checked_at timestamptz not null check(isfinite(checked_at)),
 adjustments jsonb not null check(jsonb_typeof(adjustments)='array' and jsonb_array_length(adjustments)<=50),
 ever_adjusted boolean not null,
 check(ever_adjusted or jsonb_array_length(adjustments)=0)
);
alter table private.billing_sandbox_renewal_evidence enable row level security;
alter table private.billing_sandbox_adjustment_reviews enable row level security;
revoke all on private.billing_sandbox_renewal_evidence,private.billing_sandbox_adjustment_reviews from public,anon,authenticated,service_role;

-- The requested business is authorized by the future service; the signed event
-- is only a reference. Provider GET proves actual subscription/customer linkage.
create function public.lookup_sandbox_renewal_event(p_event_id text,p_business_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('event_id',e.event_id,'transaction_id',e.object_id,'business_id',v.business_id,
 'subscription_id',v.subscription_id,'customer_id',v.customer_id,'price_id',v.price_id,'attempt_id',v.attempt_id)
 from private.billing_sandbox_events e cross join private.billing_sandbox_initial_payment_evidence v
 where e.event_id=p_event_id and e.event_type='transaction.completed' and v.business_id=p_business_id and e.object_id<>v.transaction_id
$$;
create function public.record_sandbox_renewal_evidence(p_event_id text,p_business_id uuid,p_transaction_id text,
 p_subscription_id text,p_customer_id text,p_price_id text,p_amount_minor integer,p_currency text,
 p_period_starts_at timestamptz,p_period_ends_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare v private.billing_sandbox_initial_payment_evidence%rowtype; r private.billing_sandbox_renewal_evidence%rowtype;
begin
 if p_transaction_id is null or p_transaction_id !~ '^txn_[a-z0-9]{26}$'
 or p_amount_minor is null or p_amount_minor<2900 or p_currency is distinct from 'USD'
 or p_period_starts_at is null or p_period_ends_at is null or not isfinite(p_period_starts_at) or not isfinite(p_period_ends_at)
 or p_period_ends_at<=p_period_starts_at or p_period_ends_at>p_period_starts_at+interval '32 days'
 or p_period_starts_at>clock_timestamp()+interval '5 minutes' then return 'invalid'; end if;
 select * into v from private.billing_sandbox_initial_payment_evidence where subscription_id=p_subscription_id for update;
 if not found or v.business_id is distinct from p_business_id or v.customer_id is distinct from p_customer_id or v.price_id is distinct from p_price_id
 or exists(select 1 from private.billing_sandbox_initial_payment_evidence where transaction_id=p_transaction_id)
 or not exists(select 1 from private.billing_sandbox_events e where e.event_id=p_event_id and e.event_type='transaction.completed' and e.object_id=p_transaction_id for share)
 then return 'unlinked'; end if;
 select * into r from private.billing_sandbox_renewal_evidence where transaction_id=p_transaction_id;
 if found then
  if (r.subscription_id,r.amount_minor,r.currency,r.period_starts_at,r.period_ends_at)
     is not distinct from (p_subscription_id,p_amount_minor,p_currency,p_period_starts_at,p_period_ends_at) then return 'duplicate'; end if;
  return 'conflict';
 end if;
 -- Serialize periods through the initial evidence row. No gaps, overlaps or
 -- replacement charges; historical/out-of-order events may be retried in order.
 if p_period_starts_at<v.period_ends_at or exists(select 1 from private.billing_sandbox_renewal_evidence x where x.subscription_id=v.subscription_id and
  tstzrange(x.period_starts_at,x.period_ends_at,'[)') && tstzrange(p_period_starts_at,p_period_ends_at,'[)')) then return 'conflict'; end if;
 if p_period_starts_at<>v.period_ends_at and not exists(select 1 from private.billing_sandbox_renewal_evidence x where x.subscription_id=v.subscription_id and x.period_ends_at=p_period_starts_at) then return 'gap'; end if;
 insert into private.billing_sandbox_renewal_evidence(transaction_id,subscription_id,source_event_id,amount_minor,currency,period_starts_at,period_ends_at)
 values(p_transaction_id,v.subscription_id,p_event_id,p_amount_minor,p_currency,p_period_starts_at,p_period_ends_at)
 on conflict do nothing;
 if found then return 'recorded'; end if;
 return 'conflict';
end $$;
-- Paid transaction lookup is exclusively from existing immutable evidence.
create function public.lookup_sandbox_adjustment_review(p_event_id text,p_business_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('event_id',e.event_id,'transaction_id',e.object_id,'business_id',v.business_id,
 'subscription_id',v.subscription_id,'customer_id',v.customer_id,'price_id',v.price_id)
 from private.billing_sandbox_events e join private.billing_sandbox_initial_payment_evidence v
 on (v.transaction_id=e.object_id or exists(select 1 from private.billing_sandbox_renewal_evidence r where r.transaction_id=e.object_id and r.subscription_id=v.subscription_id))
 where e.event_id=p_event_id and e.event_type='transaction.completed' and v.business_id=p_business_id
$$;
-- Trusted complete provider-list snapshot, with reduced fields only.
-- Any adjustment history permanently holds this diagnostic until a separately
-- reviewed reversal/partial refund policy exists; no automatic restoration.
create function public.record_sandbox_adjustment_review(p_event_id text,p_business_id uuid,p_transaction_id text,
 p_subscription_id text,p_customer_id text,p_checked_at timestamptz,p_adjustments jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare v private.billing_sandbox_initial_payment_evidence%rowtype; r private.billing_sandbox_adjustment_reviews%rowtype; a jsonb;
begin
 if p_checked_at is null or not isfinite(p_checked_at) or p_checked_at>clock_timestamp() or p_checked_at<clock_timestamp()-interval '5 minutes'
 or p_adjustments is null or jsonb_typeof(p_adjustments)<>'array' then return 'invalid'; end if;
 if jsonb_array_length(p_adjustments)>50 then return 'invalid'; end if;
 for a in select value from jsonb_array_elements(p_adjustments) loop
  if jsonb_typeof(a)<>'object' then return 'invalid'; end if;
  if (select count(*) from jsonb_object_keys(a))<>4 or not (a ?& array['id','action','status','type'])
   or coalesce(a->>'id','') !~ '^adj_[a-z0-9]{26}$'
   or coalesce(a->>'action','') not in ('refund','credit','chargeback','chargeback_reverse','chargeback_warning','chargeback_warning_reverse','credit_reverse')
   or coalesce(a->>'status','') not in ('pending_approval','approved','rejected','reversed')
   or coalesce(a->>'type','') not in ('full','partial') then return 'invalid'; end if;
 end loop;
 if (select count(distinct value->>'id') from jsonb_array_elements(p_adjustments))<>jsonb_array_length(p_adjustments) then return 'invalid'; end if;
 select * into v from private.billing_sandbox_initial_payment_evidence where subscription_id=p_subscription_id for update;
 if not found or v.business_id is distinct from p_business_id or v.customer_id is distinct from p_customer_id
 or not (v.transaction_id=p_transaction_id or exists(select 1 from private.billing_sandbox_renewal_evidence x where x.transaction_id=p_transaction_id and x.subscription_id=v.subscription_id))
 or not exists(select 1 from private.billing_sandbox_events e where e.event_id=p_event_id and e.event_type='transaction.completed' and e.object_id=p_transaction_id for share)
 then return 'unlinked'; end if;
 select * into r from private.billing_sandbox_adjustment_reviews where transaction_id=p_transaction_id;
 if found then
  if p_checked_at<r.checked_at then
   -- A delayed authoritative positive finding still sets the sticky hold.
   if jsonb_array_length(p_adjustments)>0 and not r.ever_adjusted then update private.billing_sandbox_adjustment_reviews set ever_adjusted=true where transaction_id=p_transaction_id; end if;
   return 'stale';
  end if;
  if p_checked_at=r.checked_at then
   if r.adjustments=p_adjustments then return 'duplicate'; end if;
   -- Conflicting same-version observations also hold, never silently clear.
   update private.billing_sandbox_adjustment_reviews set ever_adjusted=true where transaction_id=p_transaction_id;
   return 'conflict';
  end if;
  update private.billing_sandbox_adjustment_reviews set source_event_id=p_event_id,checked_at=p_checked_at,adjustments=p_adjustments,
    ever_adjusted=r.ever_adjusted or jsonb_array_length(p_adjustments)>0 where transaction_id=p_transaction_id;
  return 'updated';
 end if;
 insert into private.billing_sandbox_adjustment_reviews(transaction_id,subscription_id,source_event_id,checked_at,adjustments,ever_adjusted)
 values(p_transaction_id,v.subscription_id,p_event_id,p_checked_at,p_adjustments,jsonb_array_length(p_adjustments)>0);
 return 'recorded';
end $$;
-- Diagnostic only, never read by model admission. Five-minute freshness is
-- deliberately conservative for QA, not a production polling commitment.
create function public.inspect_sandbox_payment_coverage(p_business_id uuid)
returns text language plpgsql stable security definer set search_path='' as $$
declare v private.billing_sandbox_initial_payment_evidence%rowtype; s private.billing_sandbox_subscription_state%rowtype;
 r private.billing_sandbox_adjustment_reviews%rowtype; v_transaction text; t timestamptz:=statement_timestamp();
begin
 select * into v from private.billing_sandbox_initial_payment_evidence where business_id=p_business_id;
 if not found then return 'no_payment'; end if;
 select * into s from private.billing_sandbox_subscription_state where subscription_id=v.subscription_id;
 if not found or s.provider_status<>'active' or s.period_starts_at is null or s.period_starts_at>t or s.period_ends_at<=t
 or (s.scheduled_effective_at is not null and s.scheduled_effective_at<=t)
 or s.observed_at<t-interval '5 minutes' then return 'subscription_unverified'; end if;
 if s.period_starts_at=v.period_starts_at and s.period_ends_at=v.period_ends_at then v_transaction:=v.transaction_id;
 else select x.transaction_id into v_transaction from private.billing_sandbox_renewal_evidence x where x.subscription_id=v.subscription_id
  and x.period_starts_at=s.period_starts_at and x.period_ends_at=s.period_ends_at;
 if not found then return 'renewal_unverified'; end if; end if;
 -- Sticky hold applies to the subscription across periods, including prior charges.
 if exists(select 1 from private.billing_sandbox_adjustment_reviews x where x.subscription_id=v.subscription_id and x.ever_adjusted) then return 'adjustment_hold'; end if;
 select * into r from private.billing_sandbox_adjustment_reviews x where x.transaction_id=v_transaction;
 if not found or r.checked_at<t-interval '5 minutes' then return 'adjustment_review_required'; end if;
 -- Unknown adjustment events could relate to this QA subscription. Block
 -- conservatively, including events received after the provider scan began.
 if exists(select 1 from private.billing_sandbox_events e where e.event_type in ('adjustment.created','adjustment.updated') and e.received_at>=r.checked_at)
 or exists(select 1 from private.billing_sandbox_events e where e.object_id=v.subscription_id and e.event_type like 'subscription.%' and (e.received_at>=s.observed_at or (e.event_id<>s.source_event_id and e.occurred_at>s.provider_updated_at)))
 then return 'event_review_required'; end if;
 return 'payment_covered_candidate';
end $$;
revoke all on function public.lookup_sandbox_renewal_event(text,uuid),public.record_sandbox_renewal_evidence(text,uuid,text,text,text,text,integer,text,timestamptz,timestamptz),public.lookup_sandbox_adjustment_review(text,uuid),public.record_sandbox_adjustment_review(text,uuid,text,text,text,timestamptz,jsonb),public.inspect_sandbox_payment_coverage(uuid) from public,anon,authenticated,service_role;
grant execute on function public.lookup_sandbox_renewal_event(text,uuid),public.record_sandbox_renewal_evidence(text,uuid,text,text,text,text,integer,text,timestamptz,timestamptz),public.lookup_sandbox_adjustment_review(text,uuid),public.record_sandbox_adjustment_review(text,uuid,text,text,text,timestamptz,jsonb),public.inspect_sandbox_payment_coverage(uuid) to service_role;
commit;
