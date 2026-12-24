-- Disposable local PostgreSQL only. Run after the bootstrap and initial migration.
-- All fixtures and test functions disappear on rollback. Every assertion raises on failure.
begin;
set local row_security = on;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');

-- Invoker helpers run each statement with the active test role's privileges.
create function pg_temp.expect_rows(statement text, expected bigint)
returns void language plpgsql security invoker as $$
declare
  affected bigint;
begin
  execute statement;
  get diagnostics affected = row_count;
  if affected <> expected then
    raise exception 'Role % expected % rows, got % for %', current_user, expected, affected, statement;
  end if;
end;
$$;

create function pg_temp.expect_error(statement text, expected text)
returns void language plpgsql security invoker as $$
begin
  execute statement;
  raise exception 'Role % unexpectedly succeeded on %', current_user, statement;
exception when others then
  if sqlstate <> expected then
    raise exception 'Role % expected SQLSTATE %, got % (%) for %',
      current_user, expected, sqlstate, sqlerrm, statement;
  end if;
end;
$$;

create function pg_temp.assert_client_role()
returns void language plpgsql security invoker as $$
begin
  if current_user not in ('anon', 'authenticated') or
     exists (select from pg_roles where rolname = current_user and (rolsuper or rolbypassrls))
     or exists (select from pg_class where relnamespace = 'public'::regnamespace
                and relkind = 'r' and not row_security_active(oid)) then
    raise exception 'Tests require a non-owner role subject to RLS';
  end if;
end;
$$;

-- Only catalog checks run as the setup role.
do $$
declare
  relation regclass;
  role_name text;
begin
  if (select count(*) from pg_policies where schemaname = 'public') <> 31
    or exists (select from pg_policies where schemaname = 'public'
               and roles <> array['authenticated'::name]) then
    raise exception 'Unexpected policy count or role';
  end if;
  foreach role_name in array array['anon','authenticated'] loop
    if has_schema_privilege(role_name, 'jobtrack_private', 'USAGE')
      or has_function_privilege(role_name, 'jobtrack_private.record_application_status()', 'EXECUTE')
      or has_function_privilege(role_name, 'jobtrack_private.touch_updated_at()', 'EXECUTE') then
      raise exception 'Private trigger privileges leaked to %', role_name;
    end if;
    for relation in select oid from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
    loop
      if has_table_privilege(role_name, relation, 'TRUNCATE,REFERENCES,TRIGGER,INSERT,UPDATE')
        or has_any_column_privilege(role_name, relation, 'REFERENCES')
        or (role_name = 'anon' and (has_any_column_privilege(role_name, relation, 'SELECT,INSERT,UPDATE')
             or has_table_privilege(role_name, relation, 'DELETE'))) then
        raise exception 'Excess privileges for % on %', role_name, relation;
      end if;
    end loop;
  end loop;
end;
$$;

set local role authenticated;
select pg_temp.assert_client_role();

-- Each user creates a complete graph using auth.uid() defaults and normal INSERT grants.
do $$
declare
  subject uuid;
  company uuid;
  contact uuid;
  cv uuid;
  application uuid;
begin
  foreach subject in array array['00000000-0000-4000-8000-000000000001'::uuid,
                                 '00000000-0000-4000-8000-000000000002'::uuid] loop
    perform set_config('request.jwt.claim.sub', subject::text, true);
    insert into public.profiles(display_name) values ('Owner');
    insert into public.user_settings(weekly_goal) values (10);
    insert into public.companies(name) values ('Studio') returning id into company;
    insert into public.recruiters(company_id, name) values (company, 'Contact') returning id into contact;
    insert into public.resumes(name, storage_path) values ('CV', subject || '/cv.pdf') returning id into cv;
    insert into public.applications(company_id, recruiter_id, resume_id, role, status, applied_on)
      values (company, contact, cv, 'Engineer', 'applied', current_date) returning id into application;
    insert into public.interviews(application_id, round_name, scheduled_on)
      values (application, 'First', current_date);
    insert into public.tasks(application_id, title, due_on)
      values (application, 'Follow up', current_date);
    if (select count(*) from public.application_status_history
        where application_id = application and event_no = 1 and previous_status is null
          and new_status = 'applied') <> 1 then
      raise exception 'Missing or invalid initial event for %', subject;
    end if;
  end loop;
end;
$$;

-- Exercise each direction. A hidden target must affect zero rows, not merely throw.
do $$
declare
  subject uuid;
  other uuid;
  item record;
  owner_field text;
  company uuid;
  application uuid;
  foreign_company uuid;
  foreign_recruiter uuid;
  foreign_resume uuid;
  foreign_application uuid;
  second_company uuid;
  command text;
begin
  foreach subject in array array['00000000-0000-4000-8000-000000000001'::uuid,
                                 '00000000-0000-4000-8000-000000000002'::uuid] loop
    other := case when subject::text like '%1' then '00000000-0000-4000-8000-000000000002'::uuid
                  else '00000000-0000-4000-8000-000000000001'::uuid end;
    perform set_config('request.jwt.claim.sub', other::text, true);
    select id into strict foreign_company from public.companies;
    select id into strict foreign_recruiter from public.recruiters;
    select id into strict foreign_resume from public.resumes;
    select id into strict foreign_application from public.applications;
    perform set_config('request.jwt.claim.sub', subject::text, true);
    select id into strict company from public.companies;
    select id into strict application from public.applications;

    for item in select * from (values
      ('profiles', 'display_name', false),
      ('user_settings', 'weekly_goal', false),
      ('companies', 'location', true),
      ('recruiters', 'notes', true),
      ('resumes', 'name', true),
      ('applications', 'notes', true),
      ('interviews', 'notes', true),
      ('tasks', 'priority', true),
      ('application_status_history', 'new_status', false)
    ) as t(name, field, can_delete) loop
      owner_field := case when item.name = 'profiles' then 'id' else 'user_id' end;
      perform pg_temp.expect_rows(format('select * from public.%I', item.name), 1);
      perform pg_temp.expect_rows(format('select * from public.%I where %I = %L', item.name, owner_field, subject), 1);
      perform pg_temp.expect_rows(format('select * from public.%I where %I = %L', item.name, owner_field, other), 0);
      command := format('update public.%I set %I = %I where %I = ', item.name, item.field, item.field, owner_field);
      if item.name = 'application_status_history' then
        perform pg_temp.expect_error(command || quote_literal(subject), '42501');
        perform pg_temp.expect_error(command || quote_literal(other), '42501');
      else
        perform pg_temp.expect_rows(command || quote_literal(subject), 1);
        perform pg_temp.expect_rows(command || quote_literal(other), 0);
      end if;
      perform pg_temp.expect_error(format('update public.%I set %I = %L where %I = %L',
        item.name, owner_field, other, owner_field, subject), '42501');
      perform pg_temp.expect_error(format('update public.%I set id = gen_random_uuid()', item.name), '42501');
      if item.can_delete then
        perform pg_temp.expect_rows(format('delete from public.%I where user_id = %L', item.name, other), 0);
      else
        perform pg_temp.expect_error(format('delete from public.%I where %I = %L', item.name, owner_field, subject), '42501');
        perform pg_temp.expect_error(format('delete from public.%I where %I = %L', item.name, owner_field, other), '42501');
      end if;
    end loop;

    -- Explicit forged ownership must fail even when a valid target UUID is known.
    perform pg_temp.expect_error(format('insert into public.profiles(id) values (%L)', other), '42501');
    perform pg_temp.expect_error(format('insert into public.user_settings(user_id) values (%L)', other), '42501');
    perform pg_temp.expect_error(format('insert into public.companies(user_id,name) values (%L,''Forged'')', other), '42501');
    perform pg_temp.expect_error(format('insert into public.recruiters(user_id,company_id,name) values (%L,%L,''Forged'')', other, foreign_company), '42501');
    perform pg_temp.expect_error(format('insert into public.resumes(user_id,name,storage_path) values (%L,''Forged'',%L)', other, other || '/forged.pdf'), '42501');
    perform pg_temp.expect_error(format('insert into public.applications(user_id,company_id,role,saved_on) values (%L,%L,''Forged'',current_date)', other, foreign_company), '42501');
    perform pg_temp.expect_error(format('insert into public.interviews(user_id,application_id,round_name,scheduled_on) values (%L,%L,''Forged'',current_date)', other, foreign_application), '42501');
    perform pg_temp.expect_error(format('insert into public.tasks(user_id,application_id,title,due_on) values (%L,%L,''Forged'',current_date)', other, foreign_application), '42501');
    perform pg_temp.expect_error(format('insert into public.application_status_history(user_id,application_id,event_no,new_status) values (%L,%L,2,''offer'')', other, foreign_application), '42501');
    perform pg_temp.expect_error(format('insert into public.application_status_history(user_id,application_id,event_no,new_status) values (%L,%L,2,''offer'')', subject, application), '42501');

    -- Check owner-supplied IDs cannot be smuggled in via an upsert.
    perform pg_temp.expect_error(format('insert into public.user_settings(user_id,weekly_goal) values (%L,25) on conflict (user_id) do update set weekly_goal = 25', other), '42501');
    perform pg_temp.expect_error('insert into public.companies(id,name) values (gen_random_uuid(),''Client id'')', '42501');
    perform pg_temp.expect_error('update public.interviews set application_id = application_id', '42501');
    perform pg_temp.expect_error('update public.tasks set application_id = application_id', '42501');
    perform pg_temp.expect_error('update public.recruiters set company_id = company_id', '42501');
    perform pg_temp.expect_error('insert into public.profiles default values', '23505');
    perform pg_temp.expect_error('insert into public.user_settings default values', '23505');
    perform pg_temp.expect_error('update public.user_settings set weekly_goal = 0', '23514');
    perform pg_temp.expect_error('update public.user_settings set weekly_goal = 1000', '23514');
    perform pg_temp.expect_error('update public.applications set created_at = now()', '42501');
    perform pg_temp.expect_error('update public.resumes set storage_path = ''other.pdf''', '42501');
    perform pg_temp.expect_error('update public.resumes set version = 2', '42501');
    perform pg_temp.expect_error(format('insert into public.resumes(name,storage_path) values (''Other'',%L)', other || '/other.pdf'), '23514');
    perform pg_temp.expect_error(format('insert into public.resumes(name,storage_path) values (''Other'',%L)', subject || '/../file.pdf'), '23514');

    -- Force the deferred company FK to check within the failing statement.
    set constraints all immediate;
    perform pg_temp.expect_error(format('insert into public.applications(company_id,role,saved_on) values (%L,''X'',current_date)', foreign_company), '23503');
    perform pg_temp.expect_error(format('insert into public.recruiters(company_id,name) values (%L,''X'')', foreign_company), '23503');
    perform pg_temp.expect_error(format('update public.applications set recruiter_id = %L', foreign_recruiter), '23503');
    perform pg_temp.expect_error(format('update public.applications set resume_id = %L', foreign_resume), '23503');
    perform pg_temp.expect_error(format('insert into public.interviews(application_id,round_name,scheduled_on) values (%L,''X'',current_date)', foreign_application), '23503');
    perform pg_temp.expect_error(format('insert into public.tasks(application_id,title,due_on) values (%L,''X'',current_date)', foreign_application), '23503');
    insert into public.companies(name) values ('Second') returning id into second_company;
    perform pg_temp.expect_error(format('update public.applications set company_id = %L', second_company), '23503');
    perform pg_temp.expect_error(format('delete from public.companies where id = %L', company), '23503');
    perform pg_temp.expect_rows(format('delete from public.companies where id = %L', second_company), 1);
    set constraints all deferred;

    perform pg_temp.expect_rows('update public.user_settings set weekly_goal = 12', 1);
    perform pg_temp.expect_rows('select * from public.user_settings where weekly_goal = 12', 1);
    perform pg_temp.expect_rows('update public.applications set status = ''interview''', 1);
    perform pg_temp.expect_rows('update public.applications set status = ''interview''', 1);
    perform pg_temp.expect_rows('select * from public.application_status_history', 2);
    perform pg_temp.expect_rows('select * from public.application_status_history where event_no = 2 and previous_status = ''applied'' and new_status = ''interview''', 1);
  end loop;
end;
$$;

-- A missing identity hides all rows even with authenticated grants.
select set_config('request.jwt.claim.sub', '', true);
do $$
declare
  item record;
begin
  if auth.uid() is not null then raise exception 'Expected NULL identity'; end if;
  for item in select * from (values
    ('profiles', 'display_name'), ('user_settings', 'weekly_goal'),
    ('companies', 'location'), ('recruiters', 'notes'), ('resumes', 'name'),
    ('applications', 'notes'), ('interviews', 'notes'), ('tasks', 'priority'),
    ('application_status_history', 'new_status')
  ) as t(name, field) loop
    perform pg_temp.expect_rows(format('select * from public.%I', item.name), 0);
    if item.name <> 'application_status_history' then
      perform pg_temp.expect_rows(format('update public.%I set %I = %I', item.name, item.field, item.field), 0);
    end if;
    if item.name not in ('application_status_history','profiles','user_settings') then
      perform pg_temp.expect_rows(format('delete from public.%I', item.name), 0);
    end if;
  end loop;
  perform pg_temp.expect_error('insert into public.profiles default values', '42501');
  perform pg_temp.expect_error('insert into public.user_settings default values', '42501');
  perform pg_temp.expect_error('insert into public.companies(user_id,name) values (''00000000-0000-4000-8000-000000000001'',''No identity'')', '42501');
  perform pg_temp.expect_error('insert into public.recruiters(company_id,name) values (gen_random_uuid(),''No identity'')', '42501');
  perform pg_temp.expect_error('insert into public.resumes(name,storage_path) values (''CV'',''no-identity.pdf'')', '42501');
  perform pg_temp.expect_error('insert into public.applications(company_id,role,saved_on) values (gen_random_uuid(),''No identity'',current_date)', '42501');
  perform pg_temp.expect_error('insert into public.interviews(application_id,round_name,scheduled_on) values (gen_random_uuid(),''No identity'',current_date)', '42501');
  perform pg_temp.expect_error('insert into public.tasks(application_id,title,due_on) values (gen_random_uuid(),''No identity'',current_date)', '42501');
  perform pg_temp.expect_error('insert into public.application_status_history default values', '42501');
end;
$$;

set local role anon;
select pg_temp.assert_client_role();
do $$
declare
  name text;
begin
  foreach name in array array['profiles','user_settings','companies','applications',
    'application_status_history','recruiters','interviews','tasks','resumes'] loop
    perform pg_temp.expect_error(format('select * from public.%I', name), '42501');
    perform pg_temp.expect_error(format('insert into public.%I default values', name), '42501');
    perform pg_temp.expect_error(format('update public.%I set id = gen_random_uuid()', name), '42501');
    perform pg_temp.expect_error(format('delete from public.%I', name), '42501');
  end loop;
end;
$$;

set local role authenticated;
select pg_temp.assert_client_role();
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
savepoint before_transition;
select pg_temp.expect_rows('update public.applications set status = ''offer''', 1);
select pg_temp.expect_rows('select * from public.application_status_history where event_no = 3 and new_status = ''offer''', 1);
rollback to savepoint before_transition;
select pg_temp.expect_rows('select * from public.applications where status = ''interview''', 1);
select pg_temp.expect_rows('select * from public.application_status_history', 2);

-- User A removes optional associations and then the application.
select pg_temp.expect_rows('delete from public.recruiters', 1);
select pg_temp.expect_rows('delete from public.resumes', 1);
select pg_temp.expect_rows('select * from public.applications where recruiter_id is null and resume_id is null and company_id is not null', 1);
select pg_temp.expect_rows('select * from public.application_status_history', 2);
select pg_temp.expect_rows('delete from public.applications', 1);
select pg_temp.expect_rows('select * from public.application_status_history', 0);
select pg_temp.expect_rows('select * from public.interviews', 0);
select pg_temp.expect_rows('select * from public.tasks', 0);
select pg_temp.expect_rows('delete from public.companies', 1);

-- User B retains the entire graph and may delete the child records independently.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select pg_temp.expect_rows('select * from public.applications where recruiter_id is not null and resume_id is not null', 1);
select pg_temp.expect_rows('select * from public.application_status_history', 2);
select pg_temp.expect_rows('delete from public.interviews', 1);
select pg_temp.expect_rows('delete from public.tasks', 1);
select pg_temp.expect_rows('delete from public.applications', 1);
select pg_temp.expect_rows('delete from public.companies', 1);
select pg_temp.expect_rows('select * from public.recruiters', 0);
select pg_temp.expect_rows('select * from public.resumes', 1);

rollback;
