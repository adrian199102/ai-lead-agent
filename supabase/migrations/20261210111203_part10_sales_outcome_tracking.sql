-- Draft only: not applied to hosted database.
-- Append-only business-confirmed outcomes, independent of ICE.
create unique index sales_outcome_lead_tenant_key on public.leads(business_id,id);
create table public.sales_outcome_events (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id),
 lead_id uuid not null,
 foreign key (business_id,lead_id) references public.leads(business_id,id),
 recorded_by uuid not null default auth.uid() references auth.users(id),
 outcome text not null check (outcome in ('won','lost','pending')),
 evidence text not null check (length(evidence) between 1 and 2000 and evidence ~ '[^[:space:]]'),
 created_at timestamptz not null default clock_timestamp()
);
create index sales_outcome_events_lookup on public.sales_outcome_events(business_id,lead_id,created_at desc,id desc);
alter table public.sales_outcome_events enable row level security;
revoke all on public.sales_outcome_events from public,anon,authenticated,service_role;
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

-- Invoker retains RLS and column restrictions. Same UUID + same payload is replay.
create function public.record_sales_outcome(p_id uuid,p_business_id uuid,p_lead_id uuid,p_outcome text,p_evidence text)
returns public.sales_outcome_events language plpgsql security invoker set search_path='' as $fn$
declare r public.sales_outcome_events;
begin
 if p_id is null or auth.uid() is null then raise exception 'Access denied' using errcode='42501'; end if;
 insert into public.sales_outcome_events(id,business_id,lead_id,outcome,evidence)
 values(p_id,p_business_id,p_lead_id,p_outcome,p_evidence)
 on conflict(id) do nothing returning * into r;
 if not found then
  select * into r from public.sales_outcome_events where id=p_id;
  if not found or r.business_id is distinct from p_business_id or r.lead_id is distinct from p_lead_id or r.recorded_by is distinct from auth.uid() or r.outcome is distinct from p_outcome or r.evidence is distinct from p_evidence then
   raise exception 'Event conflict' using errcode='23505';
  end if;
 end if;
 return r;
end $fn$;
revoke all on function public.record_sales_outcome(uuid,uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.record_sales_outcome(uuid,uuid,uuid,text,text) to authenticated;

-- All-time current outcome distribution, not historical event totals.
create function public.sales_outcome_metrics(p_business_id uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.business_memberships m where m.business_id=p_business_id and m.user_id=auth.uid() and m.role in ('owner','admin')) then
  raise exception 'Access denied' using errcode='42501';
 end if;
 with latest as (
  select distinct on (lead_id) lead_id,outcome from public.sales_outcome_events
  where business_id=p_business_id order by lead_id,created_at desc,id desc
 ), counts as (
  select count(*) as total,
   count(*) filter(where e.outcome='won') as won,
   count(*) filter(where e.outcome='lost') as lost,
   count(*) filter(where e.outcome='pending') as pending,
   count(*) filter(where e.lead_id is null) as unrecorded
  from public.leads l left join latest e on e.lead_id=l.id where l.business_id=p_business_id
 )
 select jsonb_build_object('total',total,'won',won,'lost',lost,'pending',pending,'unrecorded',unrecorded,
 'win_rate',round(100.0*won/nullif(won+lost,0),2),
 'conversion_rate',round(100.0*won/nullif(total,0),2)) into result from counts;
 return result;
end $fn$;
revoke all on function public.sales_outcome_metrics(uuid) from public,anon,authenticated,service_role;
grant execute on function public.sales_outcome_metrics(uuid) to authenticated;
