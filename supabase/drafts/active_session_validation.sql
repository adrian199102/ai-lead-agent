-- Candidate only; not applied to hosted database.
-- Intended for authenticated RLS and RPC checks, not service-role requests.
create schema if not exists private;
create or replace function private.has_active_user_session()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    where s.user_id = auth.uid()
      and s.id::text = (auth.jwt()->>'session_id')
      and (s.not_after is null or s.not_after > statement_timestamp())
  );
$$;
revoke all on function private.has_active_user_session() from public, anon, authenticated, service_role;
grant usage on schema private to authenticated;
grant execute on function private.has_active_user_session() to authenticated;
-- No policies or existing RPCs changed by this candidate.
-- Verify private schema is not exposed before deployment.

-- Backend must first verify the JWT with Auth and derive both arguments
-- from that verified identity/token. Never accept these from request bodies.
create or replace function public.check_backend_active_session(p_user_id uuid, p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    where s.user_id = p_user_id and s.id = p_session_id
      and (s.not_after is null or s.not_after > statement_timestamp())
  );
$$;
revoke all on function public.check_backend_active_session(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function public.check_backend_active_session(uuid,uuid) to service_role;

-- Authenticated frontend probe: no caller-supplied identity or session ID.
create or replace function public.check_current_active_session()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $session_probe$
  select private.has_active_user_session();
$session_probe$;
revoke all on function public.check_current_active_session() from public, anon, authenticated, service_role;
grant execute on function public.check_current_active_session() to authenticated;
