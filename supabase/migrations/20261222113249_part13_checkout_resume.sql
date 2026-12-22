-- Candidate only; read-only lookup, trusted service role only.
begin;
create function public.lookup_sandbox_checkout_resume(p_business_id uuid,p_user_id uuid,p_session_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',a.id,'business_id',a.business_id,'owner_user_id',a.owner_user_id,'price_id',a.price_id,'transaction_id',a.transaction_id)
 from private.billing_sandbox_checkout_attempts a
 where a.business_id=p_business_id and a.owner_user_id=p_user_id and a.transaction_id is not null and a.bound_at is not null
 and exists(select 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_user_id and (s.not_after is null or s.not_after>statement_timestamp()))
 and exists(select 1 from auth.users u where u.id=p_user_id and u.email_confirmed_at is not null)
 and exists(select 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=p_user_id and m.role='owner')
 and not exists(select 1 from private.billing_sandbox_initial_payment_evidence e where e.attempt_id=a.id)
 and not exists(select 1 from private.billing_sandbox_events e where e.object_id=a.transaction_id and e.event_type in ('transaction.completed','transaction.paid','transaction.canceled','transaction.payment_failed','transaction.past_due'))
$$;
revoke all on function public.lookup_sandbox_checkout_resume(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.lookup_sandbox_checkout_resume(uuid,uuid,uuid) to service_role;
commit;
