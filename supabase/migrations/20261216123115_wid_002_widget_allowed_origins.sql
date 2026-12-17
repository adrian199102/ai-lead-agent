-- Draft only. No hosted application authorized.
create table private.widget_allowed_origins (
 widget_id uuid primary key references public.website_chat_widgets(id) on delete cascade,
 origins text[] not null default '{}',
 updated_at timestamptz not null default clock_timestamp(),
 updated_by uuid not null,
 check(cardinality(origins)<=20)
);
alter table private.widget_allowed_origins enable row level security;
revoke all on private.widget_allowed_origins from public,anon,authenticated,service_role;

create function public.set_widget_allowed_origins(p_business_id uuid,p_origins text[])
returns text[] language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_widget uuid; v_origin text; v_host text; v_label text; v_port text; v_clean text[];
begin
 if v_user is null or private.has_active_user_session() is distinct from true then raise exception 'Unauthorized' using errcode='28000'; end if;
 perform 1 from public.business_memberships where business_id=p_business_id and user_id=v_user and role in ('owner','admin') for update;
 if not found then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_origins is null or cardinality(p_origins)>20 or coalesce(array_ndims(p_origins),1)<>1 then raise exception 'Invalid origins' using errcode='22023'; end if;
 foreach v_origin in array p_origins loop
  if v_origin is null or length(v_origin)>512 or v_origin !~ '^https://[a-z0-9.-]+(:[0-9]{1,5})?$' then raise exception 'Invalid origin' using errcode='22023'; end if;
  v_host:=split_part(substr(v_origin,9),':',1);
  v_port:=split_part(substr(v_origin,9),':',2);
  if length(v_host)>253 or position('.' in v_host)=0 or v_host ~ '^[0-9.]+$' or (v_port<>'' and (v_port::integer<1 or v_port::integer>65535 or v_port='443' or v_port<>v_port::integer::text)) then raise exception 'Invalid origin' using errcode='22023'; end if;
  foreach v_label in array string_to_array(v_host,'.') loop
   if v_label !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' then raise exception 'Invalid origin' using errcode='22023'; end if;
  end loop;
 end loop;
 select id into v_widget from public.website_chat_widgets where business_id=p_business_id for update;
 if not found then raise exception 'Widget unavailable' using errcode='P0002'; end if;
 select coalesce(array_agg(distinct x order by x),'{}'::text[]) into v_clean from unnest(p_origins) x;
 insert into private.widget_allowed_origins(widget_id,origins,updated_by) values(v_widget,v_clean,v_user)
 on conflict(widget_id) do update set origins=excluded.origins,updated_by=excluded.updated_by,updated_at=clock_timestamp();
 return v_clean;
end $$;
revoke all on function public.set_widget_allowed_origins(uuid,text[]) from public,anon,authenticated,service_role;
grant execute on function public.set_widget_allowed_origins(uuid,text[]) to authenticated;

create function public.get_widget_embed_policy(p_widget_id uuid)
returns table(id uuid,enabled boolean,allowed_origins text[]) language sql stable security definer set search_path='' as $$
 select w.id,w.enabled,coalesce(o.origins,'{}'::text[]) from public.website_chat_widgets w left join private.widget_allowed_origins o on o.widget_id=w.id where w.id=p_widget_id
$$;
revoke all on function public.get_widget_embed_policy(uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_widget_embed_policy(uuid) to service_role;
