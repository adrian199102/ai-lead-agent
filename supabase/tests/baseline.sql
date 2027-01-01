-- Reconstructed pre-migration baseline for isolated CI only.
-- Derived from current catalog, excluding columns added by historical migrations.
create table public.leads (
 id uuid primary key default gen_random_uuid(), phone text, name text,
 stage text default 'new', status text default 'active', message_count integer default 0,
 created_at timestamp without time zone default now()
);
create table public.lead_state (
 lead_id uuid primary key references public.leads(id) on delete cascade,
 budget text, timeline text, location text, business_type text,
 qualified boolean default false, score integer default 0, last_agent text,
 updated_at timestamp without time zone default now()
);
create table public.messages (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid references public.leads(id) on delete cascade,
 direction text, message text, created_at timestamp without time zone default now()
);
create table public.agent_runs (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid references public.leads(id) on delete cascade,
 agent_name text, tokens_used integer, latency_ms integer, success boolean default true,
 created_at timestamp without time zone default now()
);
