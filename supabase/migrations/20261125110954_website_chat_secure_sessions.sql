create table if not exists public.website_chat_widgets(
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 enabled boolean not null default false,
 created_at timestamptz not null default now(),
 unique(business_id)
);
create table if not exists public.website_chat_sessions(
 id uuid primary key default gen_random_uuid(),
 widget_id uuid not null references public.website_chat_widgets(id) on delete cascade,
 business_id uuid not null references public.businesses(id) on delete cascade,
 token_hash text not null unique,
 lead_id uuid references public.leads(id) on delete set null,
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 last_message_at timestamptz,
 message_count integer not null default 0
);
create index if not exists website_chat_sessions_business_idx on public.website_chat_sessions(business_id);
alter table public.website_chat_widgets enable row level security;
alter table public.website_chat_sessions enable row level security;
revoke all on public.website_chat_widgets,public.website_chat_sessions from anon,authenticated;
grant select on public.website_chat_widgets to authenticated;
create policy website_widgets_members_read on public.website_chat_widgets for select to authenticated using (
 exists(select 1 from public.business_memberships m where m.business_id=website_chat_widgets.business_id and m.user_id=auth.uid())
);
-- Only service_role may invoke public-session operations. Browser clients never get this credential.
create or replace function public.website_chat_start(p_widget_id uuid,p_token_hash text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_business uuid; v_session uuid;
begin
 if auth.role() <> 'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid session token'; end if;
 select business_id into v_business from public.website_chat_widgets where id=p_widget_id and enabled=true;
 if v_business is null then raise exception 'Widget unavailable' using errcode='22023'; end if;
 insert into public.website_chat_sessions(widget_id,business_id,token_hash,expires_at)
 values(p_widget_id,v_business,p_token_hash,now()+interval '24 hours') returning id into v_session;
 return v_session;
end $$;
create or replace function public.website_chat_send(p_widget_id uuid,p_token_hash text,p_event_key text,p_message text,p_budget text default null,p_timeline text default null)
returns table(out_lead_id uuid,out_reply text,out_duplicate boolean,out_completeness integer,out_next_action text)
language plpgsql security definer set search_path='' as $$
declare s public.website_chat_sessions%rowtype; v_created record; v_result record; v_hash text; v_event text;
begin
 if auth.role()<>'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_event_key !~ '^[a-zA-Z0-9_-]{8,100}$' or length(trim(coalesce(p_message,'')))<1 or length(p_message)>4000 then
  raise exception 'Invalid message' using errcode='22023';
 end if;
 select * into s from public.website_chat_sessions where widget_id=p_widget_id and token_hash=p_token_hash for update;
 if not found or s.expires_at<now() or not exists(select 1 from public.website_chat_widgets where id=p_widget_id and enabled=true) then
  raise exception 'Session unavailable' using errcode='42501';
 end if;
 -- Atomic session rate limit, including repeated idempotent deliveries.
 if s.message_count>=100 then raise exception 'Session message limit exceeded' using errcode='22023'; end if;
 if s.last_message_at is not null and s.last_message_at>now()-interval '1 second' then
  raise exception 'Please wait before sending another message' using errcode='22023';
 end if;
 v_hash:=encode(extensions.digest(convert_to(jsonb_build_object('message',p_message,'budget',p_budget,'timeline',p_timeline)::text,'UTF8'),'sha256'),'hex');
 v_event:='website-'||s.id::text||'-'||p_event_key;
 if s.lead_id is null then
  select * into v_created from public.create_qualified_lead(s.business_id,v_event,v_hash,'Website visitor',null,p_message,p_budget,p_timeline);
  update public.leads set source_channel='website' where id=v_created.out_lead_id and business_id=s.business_id;
  update public.messages set channel='website',external_message_id=p_event_key where business_id=s.business_id and lead_id=v_created.out_lead_id and direction='inbound';
  update public.website_chat_sessions set lead_id=v_created.out_lead_id where id=s.id;
  s.lead_id:=v_created.out_lead_id;
  -- Existing initial lead creation stores assessment but no automatic reply; generate via next inbound only.
  return query select s.lead_id,'Thanks for reaching out. What is your timeline for proceeding?'::text,false,0,'ask_timeline'::text;
 else
  select * into v_result from public.append_assess_and_reply_inbound_message(s.business_id,s.lead_id,v_event,v_hash,p_message,p_budget,p_timeline);
  update public.messages set channel='website',external_message_id=p_event_key where id=v_result.out_message_id;
  update public.messages set channel='website' where id=v_result.out_outbound_message_id;
  return query select s.lead_id,v_result.out_outbound_reply,v_result.out_duplicate,v_result.out_completeness_score,v_result.out_next_action;
 end if;
 update public.website_chat_sessions set message_count=message_count+1,last_message_at=now() where id=s.id;
end $$;
revoke all on function public.website_chat_start(uuid,text) from public,anon,authenticated;
revoke all on function public.website_chat_send(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.website_chat_start(uuid,text) to service_role;
grant execute on function public.website_chat_send(uuid,text,text,text,text,text) to service_role;