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
