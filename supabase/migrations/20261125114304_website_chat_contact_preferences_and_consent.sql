alter table public.leads add column if not exists preferred_contact_method text;
alter table public.leads add column if not exists contact_email text;
alter table public.leads add column if not exists contact_consent boolean not null default false;
alter table public.leads add column if not exists contact_consented_at timestamptz;
alter table public.leads add constraint leads_preferred_contact_method_check check(preferred_contact_method is null or preferred_contact_method in ('email','phone'));
alter table public.website_chat_sessions add column if not exists preferred_contact_method text;
alter table public.website_chat_sessions add column if not exists contact_detail text;
alter table public.website_chat_sessions add column if not exists contact_consent boolean not null default false;
alter table public.website_chat_sessions add column if not exists contact_consented_at timestamptz;
create or replace function public.website_chat_start(p_widget_id uuid,p_token_hash text,p_contact_method text,p_contact_detail text,p_contact_consent boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_business uuid; v_session uuid;
begin
 if auth.role()<>'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid session token' using errcode='22023'; end if;
 if p_contact_consent is distinct from true or p_contact_method not in ('email','phone') or p_contact_detail is null or length(p_contact_detail)>254
 or (p_contact_method='email' and p_contact_detail !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$')
 or (p_contact_method='phone' and p_contact_detail !~ '^\+[1-9][0-9]{7,14}$')
 then raise exception 'Valid contact details and explicit consent required' using errcode='22023'; end if;
 select business_id into v_business from public.website_chat_widgets where id=p_widget_id and enabled=true;
 if v_business is null then raise exception 'Widget unavailable' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtext(p_widget_id::text));
 if (select count(*) from public.website_chat_sessions where widget_id=p_widget_id and created_at>now()-interval '1 minute')>=20 then
  raise exception 'Chat temporarily busy' using errcode='22023'; end if;
 insert into public.website_chat_sessions(widget_id,business_id,token_hash,expires_at,preferred_contact_method,contact_detail,contact_consent,contact_consented_at)
 values(p_widget_id,v_business,p_token_hash,now()+interval '24 hours',p_contact_method,trim(p_contact_detail),true,now()) returning id into v_session;
 return v_session;
end $$;
revoke all on function public.website_chat_start(uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.website_chat_start(uuid,text,text,text,boolean) to service_role;
revoke all on function public.website_chat_start(uuid,text) from public,anon,authenticated,service_role;
drop function public.website_chat_start(uuid,text);
create or replace function public.website_chat_copy_contact()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.lead_id is not null and old.lead_id is null and new.contact_consent=true then
  update public.leads set preferred_contact_method=new.preferred_contact_method,
   contact_email=case when new.preferred_contact_method='email' then new.contact_detail else null end,
   phone=case when new.preferred_contact_method='phone' then new.contact_detail else phone end,
   contact_consent=true,contact_consented_at=new.contact_consented_at
  where id=new.lead_id and business_id=new.business_id;
 end if;
 return new;
end $$;
drop trigger if exists website_chat_copy_contact_trigger on public.website_chat_sessions;
create trigger website_chat_copy_contact_trigger after update of lead_id on public.website_chat_sessions for each row execute function public.website_chat_copy_contact();