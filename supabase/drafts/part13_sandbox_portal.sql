-- Candidate only: trusted sandbox portal identity lookup; never an entitlement.
begin;
create function public.lookup_sandbox_portal_customer(p_business_id uuid,p_user_id uuid,p_session_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_user_id
 and (s.not_after is null or s.not_after>clock_timestamp()) for share;
 if not found then return null; end if;
 perform 1 from auth.users u where u.id=p_user_id and u.email_confirmed_at is not null for share;
 if not found then return null; end if;
 perform 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=p_user_id and m.role='owner' for share;
 if not found then return null; end if;
 select jsonb_build_object('business_id',v.business_id,'customer_id',v.customer_id,'subscription_id',v.subscription_id)
 into result from private.billing_sandbox_initial_payment_evidence v
 join private.billing_sandbox_checkout_attempts a on a.id=v.attempt_id and a.business_id=v.business_id
 and a.transaction_id=v.transaction_id and a.price_id=v.price_id
 join private.billing_sandbox_subscription_state s on s.business_id=v.business_id and s.subscription_id=v.subscription_id
 where v.business_id=p_business_id and a.owner_user_id=p_user_id and a.bound_at is not null
 for share of v,a,s;
 return result;
end $$;
revoke all on function public.lookup_sandbox_portal_customer(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.lookup_sandbox_portal_customer(uuid,uuid,uuid) to service_role;
commit;
