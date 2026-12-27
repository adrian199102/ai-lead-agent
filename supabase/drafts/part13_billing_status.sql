-- Candidate only. Status is diagnostic; never an authorization or grant.
begin;
create function public.inspect_workspace_billing_status(p_business_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); t private.billing_trial_entitlements%rowtype;
 p private.billing_trial_usage_policies%rowtype;
 trial_state text:='not_started'; budget_state text:='not_configured';
 coverage text; n timestamptz;
begin
 if u is null or (select auth.role()) is distinct from 'authenticated'
    or not private.has_active_user_session() then raise exception 'Active session required' using errcode='28000'; end if;
 if not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then
  raise exception 'Verified account required' using errcode='42501';
 end if;
 perform 1 from auth.sessions s where s.user_id=u and s.id::text=(auth.jwt()->>'session_id')
   and (s.not_after is null or s.not_after>clock_timestamp()) for share;
 if not found then raise exception 'Active session required' using errcode='28000'; end if;
 perform 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=u and m.role='owner' for share;
 if not found then raise exception 'Workspace unavailable' using errcode='42501'; end if;
 n:=clock_timestamp();
 select * into t from private.billing_trial_entitlements where business_id=p_business_id;
 if found then
  trial_state:=case when not exists(select 1 from private.billing_trial_claims c where c.business_id=p_business_id and c.claimed_at=t.trial_starts_at) then 'unverified'
    when n<t.trial_starts_at then 'not_started'
    when n>=t.trial_ends_at then 'expired' else 'trialing' end;
  select * into p from private.billing_trial_usage_policies where business_id=p_business_id;
  if found then
   budget_state:=case when not p.enabled then 'disabled'
    when p.reserved_tokens>=p.token_limit or p.reserved_calls>=p.model_call_limit then 'exhausted' else 'configured' end;
  end if;
 end if;
 coverage:=public.inspect_sandbox_payment_coverage(p_business_id);
 -- Do not return provider identifiers, owner identity, raw events or tokens.
 return jsonb_build_object('trial_status',trial_state,'trial_starts_at',t.trial_starts_at,'trial_ends_at',t.trial_ends_at,
  'budget_status',budget_state,'reserved_tokens',p.reserved_tokens::text,'token_limit',p.token_limit::text,
  'reserved_calls',p.reserved_calls::text,'model_call_limit',p.model_call_limit::text,
  'sandbox_payment_status',coverage,'access_granted',false);
end $$;
revoke all on function public.inspect_workspace_billing_status(uuid) from public,anon,authenticated,service_role;
grant execute on function public.inspect_workspace_billing_status(uuid) to authenticated;
commit;
