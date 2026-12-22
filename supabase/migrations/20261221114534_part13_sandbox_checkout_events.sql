-- Candidate only: do not apply to hosted databases until validated and approved.
-- Sandbox-specific state cannot confer paid entitlements.
begin;
create table private.billing_sandbox_checkout_attempts (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null unique references public.businesses(id),
 owner_user_id uuid not null,
 price_id text not null check(price_id ~ '^pri_[a-z0-9]{26}$'),
 transaction_id text unique check(transaction_id ~ '^txn_[a-z0-9]{26}$'),
 created_at timestamptz not null default clock_timestamp(),
 bound_at timestamptz,
 check ((transaction_id is null)=(bound_at is null))
);
create table private.billing_sandbox_events (
 event_id text primary key check(event_id ~ '^evt_[a-z0-9]{26}$'),
 event_type text not null check(event_type in ('transaction.completed','transaction.payment_failed','transaction.past_due','transaction.canceled','subscription.created','subscription.activated','subscription.updated','subscription.past_due','subscription.paused','subscription.resumed','subscription.canceled','subscription.trialing','adjustment.created','adjustment.updated')),
 occurred_at timestamptz not null,
 object_id text not null check (
 (event_type like 'transaction.%' and object_id ~ '^txn_[a-z0-9]{26}$') or
 (event_type like 'subscription.%' and object_id ~ '^sub_[a-z0-9]{26}$') or
 (event_type like 'adjustment.%' and object_id ~ '^adj_[a-z0-9]{26}$')),
 received_at timestamptz not null default clock_timestamp()
);
alter table private.billing_sandbox_checkout_attempts enable row level security;
alter table private.billing_sandbox_events enable row level security;
revoke all on private.billing_sandbox_checkout_attempts,private.billing_sandbox_events from public,anon,authenticated,service_role;

create function public.begin_sandbox_checkout(p_business_id uuid,p_user_id uuid,p_session_id uuid,p_price_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare attempt_id uuid;
begin
 if p_price_id is null or p_price_id !~ '^pri_[a-z0-9]{26}$' then raise exception 'Invalid price' using errcode='22023'; end if;
 if not exists(select 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_user_id and (s.not_after is null or s.not_after>clock_timestamp()) for share) then return jsonb_build_object('status','unauthorized'); end if;
 if not exists(select 1 from auth.users where id=p_user_id and email_confirmed_at is not null) then return jsonb_build_object('status','unauthorized'); end if;
 perform 1 from public.business_memberships where business_id=p_business_id and user_id=p_user_id and role='owner' for share;
 if not found then return jsonb_build_object('status','forbidden'); end if;
 insert into private.billing_sandbox_checkout_attempts(business_id,owner_user_id,price_id)
 values(p_business_id,p_user_id,p_price_id) on conflict(business_id) do nothing returning id into attempt_id;
 if not found then return jsonb_build_object('status','pending'); end if;
 return jsonb_build_object('status','reserved','id',attempt_id);
end $$;
-- Bind even if membership changed after provider I/O; never disclose a transaction
-- to an unauthorized caller. A second bind cannot overwrite a provider ID.
create function public.bind_sandbox_checkout(p_attempt_id uuid,p_transaction_id text,p_user_id uuid,p_session_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare workspace uuid;
begin
 update private.billing_sandbox_checkout_attempts set transaction_id=p_transaction_id,bound_at=clock_timestamp()
 where id=p_attempt_id and owner_user_id=p_user_id and transaction_id is null returning business_id into workspace;
 if not found then return false; end if;
 if not exists(select 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_user_id and (s.not_after is null or s.not_after>clock_timestamp()) for share) then return false; end if;
 return exists(select 1 from public.business_memberships where business_id=workspace and user_id=p_user_id and role='owner' for share);
end $$;
create function public.record_sandbox_billing_event(p_event_id text,p_event_type text,p_occurred_at timestamptz,p_object_id text)
returns text language plpgsql security definer set search_path='' as $$
begin
 insert into private.billing_sandbox_events(event_id,event_type,occurred_at,object_id)
 values(p_event_id,p_event_type,p_occurred_at,p_object_id) on conflict(event_id) do nothing;
 if found then return 'recorded'; end if;
 if exists(select 1 from private.billing_sandbox_events where event_id=p_event_id and event_type=p_event_type and occurred_at=p_occurred_at and object_id=p_object_id) then return 'duplicate'; end if;
 return 'conflict';
end $$;
revoke all on function public.begin_sandbox_checkout(uuid,uuid,uuid,text),public.bind_sandbox_checkout(uuid,text,uuid,uuid),public.record_sandbox_billing_event(text,text,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.begin_sandbox_checkout(uuid,uuid,uuid,text),public.bind_sandbox_checkout(uuid,text,uuid,uuid),public.record_sandbox_billing_event(text,text,timestamptz,text) to service_role;
commit;
