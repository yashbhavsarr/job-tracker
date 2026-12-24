-- Catalog inspection only. Run with the linked V2 CLI and --read-only.
-- No private records, user identities or credentials are returned.
with relations as (
  select c.oid, c.relname, c.relrowsecurity
  from pg_catalog.pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
), roles as (
  select unnest(array['anon', 'authenticated']) as role_name
), privileges as (
  select r.relname, role_name,
    array(select op from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) op
      where has_table_privilege(role_name, r.oid, op)) as table_ops,
    array(select a.attname from pg_attribute a where a.attrelid = r.oid and a.attnum > 0
      and not a.attisdropped and has_column_privilege(role_name, r.oid, a.attnum, 'INSERT') order by a.attname) as insert_columns,
    array(select a.attname from pg_attribute a where a.attrelid = r.oid and a.attnum > 0
      and not a.attisdropped and has_column_privilege(role_name, r.oid, a.attnum, 'UPDATE') order by a.attname) as update_columns,
    has_any_column_privilege(role_name, r.oid, 'SELECT') as can_read,
    has_any_column_privilege(role_name, r.oid, 'REFERENCES') as can_reference
  from relations r cross join roles
)
select
  current_setting('server_version') as version,
  current_setting('transaction_read_only') as read_only,
  (select jsonb_agg(version order by version) from supabase_migrations.schema_migrations) as migrations,
  (select jsonb_agg(jsonb_build_object('name', relname, 'rls', relrowsecurity,
    'required', (select count(*) from pg_attribute where attrelid = r.oid and attnum > 0 and not attisdropped and attnotnull))
    order by relname) from relations r) as tables,
  (select jsonb_agg(to_jsonb(p) order by tablename, policyname)
    from pg_policies p where schemaname = 'public') as policies,
  (select jsonb_agg(jsonb_build_object('table', r.relname, 'kind', c.contype, 'validated', c.convalidated,
    'definition', pg_get_constraintdef(c.oid)) order by r.relname, c.conname)
    from pg_constraint c join relations r on r.oid = c.conrelid) as constraints,
  (select jsonb_agg(jsonb_build_object('name', i.relname, 'valid', x.indisvalid, 'definition', pg_get_indexdef(i.oid))
    order by i.relname) from pg_index x join relations r on r.oid = x.indrelid
    join pg_class i on i.oid = x.indexrelid) as indexes,
  (select jsonb_agg(jsonb_build_object('table', r.relname, 'enabled', t.tgenabled, 'definition', pg_get_triggerdef(t.oid))
    order by r.relname, t.tgname) from pg_trigger t join relations r on r.oid = t.tgrelid where not t.tgisinternal) as triggers,
  (select jsonb_agg(jsonb_build_object('name', p.proname, 'definer', p.prosecdef,
    'config', p.proconfig, 'anon_execute', has_function_privilege('anon',p.oid,'EXECUTE'),
    'authenticated_execute', has_function_privilege('authenticated',p.oid,'EXECUTE'))
    order by p.proname) from pg_proc p where p.pronamespace = 'jobtrack_private'::regnamespace) as functions,
  (select jsonb_agg(to_jsonb(p) order by role_name, relname) from privileges p) as grants,
  (select jsonb_agg(jsonb_build_object('role',role_name,'bypass',rolbypassrls or rolsuper,
    'private_usage',has_schema_privilege(role_name,'jobtrack_private','USAGE'),
    'enum_usage',has_type_privilege(role_name,'public.application_status','USAGE')))
    from roles join pg_roles on rolname = role_name) as role_flags,
  (select jsonb_agg(enumlabel order by enumsortorder) from pg_enum
    where enumtypid = 'public.application_status'::regtype) as statuses;
