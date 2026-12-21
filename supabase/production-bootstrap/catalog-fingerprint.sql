-- Read-only public application catalog fingerprint. Excludes platform-managed schemas.
with rel as (
 select c.oid,c.relname,c.relkind,c.relrowsecurity,c.relforcerowsecurity,c.relowner
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind in ('r','p','v','m','S')
), roles as (select unnest(array['anon','authenticated','service_role']) as role),
objects as (
 select 'relation' as kind, r.relname::text as name,
 jsonb_build_array(r.relkind,r.relrowsecurity,r.relforcerowsecurity,pg_get_userbyid(r.relowner),
 case when r.relkind in ('v','m') then pg_get_viewdef(r.oid,false) end) as definition from rel r
 union all
 select 'column',r.relname||'.'||a.attname,jsonb_build_array(a.attnum,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attidentity,a.attgenerated,pg_get_expr(d.adbin,d.adrelid))
 from rel r join pg_attribute a on a.attrelid=r.oid left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
 where a.attnum>0 and not a.attisdropped
 union all
 select 'constraint',r.relname||'.'||c.conname,jsonb_build_array(pg_get_constraintdef(c.oid,false),c.convalidated)
 from rel r join pg_constraint c on c.conrelid=r.oid
 union all
 select 'index',r.relname||'.'||ic.relname,jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready)
 from rel r join pg_index i on i.indrelid=r.oid join pg_class ic on ic.oid=i.indexrelid
 union all
 select 'policy',r.relname||'.'||p.polname,jsonb_build_array(p.polcmd,p.polpermissive,
 (select jsonb_agg(case when x=0 then 'PUBLIC' else pg_get_userbyid(x) end order by case when x=0 then 'PUBLIC' else pg_get_userbyid(x) end) from unnest(p.polroles) x),pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid))
 from rel r join pg_policy p on p.polrelid=r.oid
 union all
 select 'trigger',r.relname||'.'||t.tgname,jsonb_build_array(pg_get_triggerdef(t.oid,false),t.tgenabled)
 from rel r join pg_trigger t on t.tgrelid=r.oid where not t.tgisinternal
 union all
 select 'function',p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
 jsonb_build_array(pg_get_functiondef(p.oid),pg_get_userbyid(p.proowner))
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind in ('f','p','w')
 union all
 select 'function_acl',p.proname||'('||pg_get_function_identity_arguments(p.oid)||')/'||roles.role,
 jsonb_build_array(has_function_privilege(roles.role,p.oid,'EXECUTE'))
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join roles where n.nspname='public'
 union all
 select 'table_acl',r.relname||'/'||roles.role,jsonb_build_array(has_table_privilege(roles.role,r.oid,'SELECT'),has_table_privilege(roles.role,r.oid,'INSERT'),has_table_privilege(roles.role,r.oid,'UPDATE'),has_table_privilege(roles.role,r.oid,'DELETE'),has_table_privilege(roles.role,r.oid,'TRUNCATE'),has_table_privilege(roles.role,r.oid,'REFERENCES'),has_table_privilege(roles.role,r.oid,'TRIGGER'))
 from rel r cross join roles where r.relkind<>'S'
 union all
 select 'sequence_acl',r.relname||'/'||roles.role,jsonb_build_array(has_sequence_privilege(roles.role,r.oid,'USAGE'),has_sequence_privilege(roles.role,r.oid,'SELECT'),has_sequence_privilege(roles.role,r.oid,'UPDATE'))
 from rel r cross join roles where r.relkind='S'
)
select kind, count(*)::integer as objects, md5(string_agg(name||':'||md5(definition::text),E'\n' order by name collate "C")) as fingerprint from objects group by kind order by kind collate "C";
