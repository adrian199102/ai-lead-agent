-- Secure all existing public application tables; no client policies until tenant auth is implemented.
alter table public.leads enable row level security;
alter table public.lead_state enable row level security;
alter table public.messages enable row level security;
alter table public.agent_runs enable row level security;

revoke all privileges on table public.leads, public.lead_state, public.messages, public.agent_runs from anon, authenticated;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.business_memberships (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','agent','viewer')),
  primary key (business_id,user_id)
);
alter table public.leads add column if not exists business_id uuid references public.businesses(id);
alter table public.lead_state add column if not exists business_id uuid references public.businesses(id);
alter table public.messages add column if not exists business_id uuid references public.businesses(id);
alter table public.agent_runs add column if not exists business_id uuid references public.businesses(id);

create table if not exists public.inbound_events (
  business_id uuid not null references public.businesses(id),
  event_key text not null,
  payload_hash text not null,
  lead_id uuid references public.leads(id),
  created_at timestamptz not null default now(),
  primary key (business_id,event_key)
);
create index if not exists leads_business_id_idx on public.leads(business_id);
create index if not exists lead_state_business_id_idx on public.lead_state(business_id);
create index if not exists messages_business_id_idx on public.messages(business_id);
create index if not exists agent_runs_business_id_idx on public.agent_runs(business_id);

alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;
alter table public.inbound_events enable row level security;
revoke all privileges on table public.businesses,public.business_memberships,public.inbound_events from anon,authenticated;
