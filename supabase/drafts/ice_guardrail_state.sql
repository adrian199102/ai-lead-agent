-- Draft: additive guardrail state; not an applied migration.
alter table public.website_chat_sessions
 add column ice_status text not null default 'active' check (ice_status in ('active','human_follow_up','blocked','completed')),
 add column ice_attempts integer not null default 0 check (ice_attempts>=0),
 add column ice_accounted_tokens bigint not null default 0 check (ice_accounted_tokens>=0),
 add column ice_unproductive integer not null default 0 check (ice_unproductive>=0),
 add column ice_failures integer not null default 0 check (ice_failures>=0),
 add column ice_reason text,
 add column ice_suspended_at timestamptz,
 add constraint ice_suspension_state_check check ((ice_status='active' and ice_suspended_at is null and ice_reason is null) or (ice_status<>'active' and ice_suspended_at is not null and ice_reason is not null));
alter table public.conversation_turns
 add column ice_reserved_tokens integer check (ice_reserved_tokens between 1 and 7000),
 add column ice_attempt_lease uuid,
 add column ice_denial_lease uuid,
 add column ice_denial_reason text,
 add constraint ice_reservation_pair_check check ((ice_reserved_tokens is null)=(ice_attempt_lease is null));
-- Charge historical turns including ambiguous failed or processing attempts.
-- Missing usage is conservatively charged the entire allowance.
update public.website_chat_sessions s set ice_attempts=a.attempts,ice_accounted_tokens=a.tokens
from (select session_id,business_id,count(*)::integer as attempts,sum(case when input_tokens is null or output_tokens is null then 7000::bigint else input_tokens::bigint+output_tokens end) as tokens from public.conversation_turns group by session_id,business_id) a
where s.id=a.session_id and s.business_id=a.business_id;
-- A reservation is charged durably before dispatch. No refunds on ambiguous failures.
-- A second call with the same lease must never authorize another model dispatch.
create function public.reserve_ice_model_attempt(p_lease_id uuid,p_tokens integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare t public.conversation_turns%rowtype; s public.website_chat_sessions%rowtype; reason text;
begin
 if p_tokens is null or p_tokens<1 then raise exception 'Invalid allowance' using errcode='22023'; end if;
 select * into t from public.conversation_turns where lease_id=p_lease_id;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 select * into s from public.website_chat_sessions where id=t.session_id and business_id=t.business_id for update;
 if not found or s.expires_at<=clock_timestamp() or not s.contact_consent or not exists(select 1 from public.website_chat_widgets w where w.id=s.widget_id and w.business_id=s.business_id and w.enabled) then raise exception 'Session unavailable' using errcode='42501'; end if;
 select * into t from public.conversation_turns where id=t.id and lease_id=p_lease_id and status='processing' and lease_expires_at>clock_timestamp() for update;
 if not found then raise exception 'Lease unavailable' using errcode='42501'; end if;
 if t.ice_denial_lease=p_lease_id then return jsonb_build_object('allow',false,'reason',t.ice_denial_reason); end if;
 if t.ice_attempt_lease=p_lease_id then return jsonb_build_object('allow',false,'reason','already_reserved'); end if;
 reason:=case when s.ice_status<>'active' then s.ice_status when s.ice_attempts>=15 then 'turn_limit' when s.ice_accounted_tokens+p_tokens>7000 then 'token_limit' when s.ice_unproductive>=3 then 'no_progress' when s.ice_failures>=2 then 'model_failure' end;
 if reason is not null then
 update public.conversation_turns set ice_denial_lease=p_lease_id,ice_denial_reason=reason where id=t.id;
 return jsonb_build_object('allow',false,'reason',reason); end if;
 update public.website_chat_sessions set ice_attempts=ice_attempts+1,ice_accounted_tokens=ice_accounted_tokens+p_tokens where id=s.id and business_id=s.business_id;
 update public.conversation_turns set ice_reserved_tokens=p_tokens,ice_attempt_lease=p_lease_id where id=t.id;
 return jsonb_build_object('allow',true,'reservedTokens',p_tokens);
end $$;
revoke all on function public.reserve_ice_model_attempt(uuid,integer) from public,anon,authenticated;
grant execute on function public.reserve_ice_model_attempt(uuid,integer) to service_role;
