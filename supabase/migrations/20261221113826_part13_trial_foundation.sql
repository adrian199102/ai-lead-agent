-- Part 13 trial foundation CANDIDATE ONLY. No hosted application approval.
-- No historical workspace is automatically granted a trial; no charge or model admission.
BEGIN;
create table private.billing_trial_claims (
  owner_user_id uuid primary key,
  business_id uuid not null unique,
  claimed_at timestamptz not null
);
-- Keep the claim even if a workspace is removed; retention reviewed before activation.
create table private.billing_trial_entitlements (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  trial_starts_at timestamptz not null,
  trial_ends_at timestamptz not null,
  constraint billing_trial_exact_duration check (trial_ends_at = trial_starts_at + interval '336 hours')
);
alter table private.billing_trial_claims enable row level security;
alter table private.billing_trial_entitlements enable row level security;
revoke all on private.billing_trial_claims,private.billing_trial_entitlements from public,anon,authenticated,service_role;

create function public.start_billing_trial(p_business_id uuid)
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_trial private.billing_trial_entitlements%rowtype;
  v_now timestamptz;
begin
  if v_user is null or (select auth.role()) is distinct from 'authenticated'
     or not private.has_active_user_session() then
    raise exception 'Active session required' using errcode='28000';
  end if;
  if not exists(select 1 from auth.users u where u.id=v_user and u.email_confirmed_at is not null) then
    raise exception 'Verified account required' using errcode='42501';
  end if;
  -- Recheck session while locking the actual session row through completion.
  perform 1 from auth.sessions s where s.user_id=v_user and s.id::text=(auth.jwt()->>'session_id')
    and (s.not_after is null or s.not_after>clock_timestamp()) for share;
  if not found then raise exception 'Active session required' using errcode='28000'; end if;
  -- Reject foreign workspaces before attempting to take their row lock.
  if not exists(select 1 from public.business_memberships m where m.business_id=p_business_id
              and m.user_id=v_user and m.role='owner') then
    raise exception 'Workspace unavailable' using errcode='42501';
  end if;
  -- Authorization remains stable during the claim. Serialize competing claims
  -- for one workspace using the workspace row; unique owner claim serializes
  -- claims across different workspaces.
  perform 1 from public.businesses b where b.id=p_business_id for update;
  if not found then raise exception 'Workspace unavailable' using errcode='42501'; end if;
  select m.role into v_role from public.business_memberships m
    where m.business_id=p_business_id and m.user_id=v_user for share;
  if v_role is distinct from 'owner' then
    raise exception 'Workspace unavailable' using errcode='42501';
  end if;
  select * into v_trial from private.billing_trial_entitlements e where e.business_id=p_business_id;
  if not found then
    v_now := clock_timestamp();
    insert into private.billing_trial_claims(owner_user_id,business_id,claimed_at)
      values(v_user,p_business_id,v_now) on conflict do nothing;
    if not found then raise exception 'Trial already claimed' using errcode='42501'; end if;
    insert into private.billing_trial_entitlements(business_id,trial_starts_at,trial_ends_at)
      values(p_business_id,v_now,v_now+interval '336 hours') returning * into v_trial;
  end if;
  return jsonb_build_object('status',case when clock_timestamp()<v_trial.trial_ends_at then 'trialing' else 'expired' end,
    'trial_starts_at',v_trial.trial_starts_at,'trial_ends_at',v_trial.trial_ends_at);
end;
$$;
revoke all on function public.start_billing_trial(uuid) from public,anon,authenticated,service_role;
grant execute on function public.start_billing_trial(uuid) to authenticated;
COMMIT;
