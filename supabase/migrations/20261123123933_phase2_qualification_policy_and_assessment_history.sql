create table public.business_qualification_rules (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 required_fields text[] not null default array['budget','timeline']::text[],
 updated_at timestamptz not null default now(),
 constraint valid_required_fields check (required_fields in (array['budget']::text[],array['timeline']::text[],array['budget','timeline']::text[],array['timeline','budget']::text[]))
);
create table public.qualification_assessments (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 lead_id uuid not null references public.leads(id) on delete cascade,
 policy_version integer not null default 1,
 required_fields text[] not null,
 missing_fields text[] not null,
 completeness_score integer not null check (completeness_score between 0 and 100),
 next_action text not null check (next_action in ('ask_budget','ask_timeline','review_qualification')),
 qualification_decision text not null default 'pending' check (qualification_decision = 'pending'),
 source_event_key text,
 created_at timestamptz not null default now(),
 unique(lead_id,policy_version)
);
create index qualification_assessments_business_lead_idx on public.qualification_assessments(business_id,lead_id);
alter table public.business_qualification_rules enable row level security;
alter table public.qualification_assessments enable row level security;
create policy "members read qualification rules" on public.business_qualification_rules for select to authenticated using (app_private.is_business_member(business_id));
create policy "members read assessments" on public.qualification_assessments for select to authenticated using (app_private.is_business_member(business_id));
grant select on public.business_qualification_rules,public.qualification_assessments to authenticated;
revoke all on public.business_qualification_rules,public.qualification_assessments from anon;
create function app_private.record_initial_qualification() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_required text[]; v_missing text[]:=array[]::text[]; v_score integer; v_action text;
begin
 select r.required_fields into v_required from public.business_qualification_rules r where r.business_id=new.business_id;
 v_required:=coalesce(v_required,array['budget','timeline']::text[]);
 if 'budget'=any(v_required) and nullif(btrim(new.budget),'') is null then v_missing:=array_append(v_missing,'budget'); end if;
 if 'timeline'=any(v_required) and nullif(btrim(new.timeline),'') is null then v_missing:=array_append(v_missing,'timeline'); end if;
 v_score:=100*(cardinality(v_required)-cardinality(v_missing))/cardinality(v_required);
 v_action:=case when 'budget'=any(v_missing) then 'ask_budget' when 'timeline'=any(v_missing) then 'ask_timeline' else 'review_qualification' end;
 insert into public.qualification_assessments(business_id,lead_id,required_fields,missing_fields,completeness_score,next_action,source_event_key)
 values(new.business_id,new.lead_id,v_required,v_missing,v_score,v_action,null);
 return new;
end $$;
create trigger record_initial_qualification_after_insert after insert on public.lead_state for each row execute function app_private.record_initial_qualification();
revoke all on function app_private.record_initial_qualification() from public,anon,authenticated;