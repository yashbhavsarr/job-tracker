-- Run against a fresh disposable database after the initial migration.
-- The local bootstrap provides auth.users and auth.uid(). No fixtures are retained.
begin;

do $$
declare
  item record;
  actual integer;
begin
  if (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r') <> 9
     or (select count(*) from pg_policies where schemaname = 'public') <> 31 then
    raise exception 'Expected nine tables and 31 policies';
  end if;

  -- PostgreSQL 18 represents NOT NULL as constraints. Check it through pg_attribute
  -- instead so this test also works on PostgreSQL 15 through 17.
  for item in select * from (values
    ('profiles', 0, 1, 1, 3, 3),
    ('user_settings', 1, 1, 1, 5, 3),
    ('companies', 1, 1, 1, 5, 4),
    ('recruiters', 1, 2, 3, 6, 4),
    ('resumes', 3, 1, 3, 8, 4),
    ('applications', 1, 4, 11, 8, 4),
    ('application_status_history', 0, 1, 2, 6, 1),
    ('interviews', 0, 1, 4, 7, 4),
    ('tasks', 0, 1, 2, 8, 4)
  ) as t(name, unique_count, fk_count, check_count, required_count, policy_count)
  loop
    if not exists (select from pg_class where oid = ('public.' || item.name)::regclass and relrowsecurity)
      or (select count(*) from pg_policies where schemaname = 'public' and tablename = item.name) <> item.policy_count
      or (select count(*) from pg_attribute where attrelid = ('public.' || item.name)::regclass
            and attnum > 0 and not attisdropped and attnotnull) <> item.required_count then
      raise exception 'Unexpected required fields, RLS or policy count on %', item.name;
    end if;
    select count(*) into actual from pg_constraint
    where conrelid = ('public.' || item.name)::regclass and contype = 'p' and convalidated;
    if actual <> 1 then raise exception 'Expected one primary key on %', item.name; end if;
    if exists (select from pg_constraint where conrelid = ('public.' || item.name)::regclass and not convalidated)
      or (select count(*) from pg_constraint where conrelid = ('public.' || item.name)::regclass and contype = 'u') <> item.unique_count
      or (select count(*) from pg_constraint where conrelid = ('public.' || item.name)::regclass and contype = 'f') <> item.fk_count
      or (select count(*) from pg_constraint where conrelid = ('public.' || item.name)::regclass and contype = 'c') <> item.check_count then
      raise exception 'Unexpected constraints on %', item.name;
    end if;
  end loop;

  if (select count(*) from pg_index where indrelid in
      (select oid from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r')
      and indisvalid) <> 26 then raise exception 'Unexpected index count'; end if;
  if (select count(*) from pg_trigger where not tgisinternal and tgenabled = 'O'
      and tgrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace)) <> 9
    then raise exception 'Missing application triggers'; end if;
  if (select prosecdef from pg_proc where oid = 'jobtrack_private.touch_updated_at()'::regprocedure)
    or not (select prosecdef from pg_proc where oid = 'jobtrack_private.record_application_status()'::regprocedure)
    or exists (select from pg_proc where pronamespace = 'jobtrack_private'::regnamespace
               and not coalesce('search_path=pg_catalog, pg_temp' = any(proconfig), false)) then
    raise exception 'Unexpected trigger privileges or search path';
  end if;
  if enum_range(null::public.application_status)::text <> '{saved,applied,screening,interview,offer,rejected,withdrawn}' then
    raise exception 'Unexpected status vocabulary';
  end if;
end;
$$;

-- A privileged account deletion must remove the entire graph, even when the
-- application still references the company, recruiter and resume.
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000003');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
insert into public.profiles(display_name) values ('Test');
insert into public.user_settings default values;
insert into public.companies(name) values ('Studio');
insert into public.recruiters(company_id,name) select id, 'Contact' from public.companies;
insert into public.resumes(name,storage_path) values ('CV', auth.uid() || '/cv.pdf');
insert into public.applications(company_id,recruiter_id,resume_id,role,status,applied_on)
select c.id, r.id, v.id, 'Engineer', 'offer', current_date
from public.companies c cross join public.recruiters r cross join public.resumes v;
insert into public.tasks(application_id,title,due_on) select id, 'Follow up', current_date from public.applications;
insert into public.interviews(application_id,round_name,scheduled_at) select id, 'Final', now() from public.applications;
do $$
begin
  if (select count(*) from public.application_status_history) <> 1
    or not exists (select from public.application_status_history where previous_status is null and new_status = 'offer') then
    raise exception 'A direct offer must have one initial event';
  end if;
end;
$$;
reset role;
delete from auth.users where id = '00000000-0000-4000-8000-000000000003';
set constraints all immediate;
do $$
declare
  relation regclass;
  remaining bigint;
begin
  for relation in select oid from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
  loop
    execute format('select count(*) from %s', relation) into remaining;
    if remaining <> 0 then raise exception 'Account deletion left records in %', relation; end if;
  end loop;
end;
$$;
rollback;
