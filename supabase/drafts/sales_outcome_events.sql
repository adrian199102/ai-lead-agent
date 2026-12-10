-- Draft only: not applied to hosted database.
-- Append-only business-confirmed outcomes, independent of ICE.
create table public.sales_outcome_events (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id),
 lead_id uuid not null references public.leads(id),
 recorded_by uuid not null default auth.uid() references auth.users(id),
 outcome text not null check (outcome in ('won','lost','pending')),
 evidence text not null check (length(btrim(evidence)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index sales_outcome_events_lookup on public.sales_outcome_events(business_id,lead_id,created_at desc,id desc);
alter table public.sales_outcome_events enable row level security;
revoke all on public.sales_outcome_events from public,anon,authenticated;
grant select on public.sales_outcome_events to authenticated;
grant insert (id,business_id,lead_id,outcome,evidence) on public.sales_outcome_events to authenticated;
create policy sales_outcome_read on public.sales_outcome_events for select to authenticated using (
 exists(select 1 from public.business_memberships m where m.business_id=sales_outcome_events.business_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin'))
);
create policy sales_outcome_insert on public.sales_outcome_events for insert to authenticated with check (
 recorded_by=(select auth.uid()) and
 exists(select 1 from public.business_memberships m where m.business_id=sales_outcome_events.business_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) and
 exists(select 1 from public.leads l where l.id=sales_outcome_events.lead_id and l.business_id=sales_outcome_events.business_id)
);
-- No UPDATE/DELETE grants or policies. Client must reuse event UUID on retry.
