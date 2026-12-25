-- Run only on a disposable local database after both migrations.
begin;
insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');

-- Fail the last write, after the application, status trigger and follow-up.
create function pg_temp.fail_interview() returns trigger language plpgsql as $$
begin
  if new.scheduled_on = date '2099-01-01' then raise exception 'Test failure' using errcode = '22023'; end if;
  return new;
end;
$$;
create trigger test_interview_failure before insert or update on public.interviews
  for each row execute function pg_temp.fail_interview();

set local role authenticated;
do $$
declare
  request_id uuid := gen_random_uuid();
  app_id uuid;
  version timestamptz;
begin
  if has_function_privilege('anon', 'public.save_application'::regproc, 'execute')
    or not row_security_active('public.applications') then
    raise exception 'Unexpected privileges';
  end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  app_id := public.save_application('ACME', 'Engineer', 'applied', 'remote', current_date,
    p_request_id => request_id, p_follow_up => current_date + 1, p_interview => current_date + 2);
  if public.save_application('ACME', 'Engineer', 'applied', 'remote', current_date,
      p_request_id => request_id, p_follow_up => current_date + 1, p_interview => current_date + 2) <> app_id
    or (select count(*) from public.applications) <> 1
    or (select count(*) from public.tasks) <> 1
    or (select count(*) from public.interviews) <> 1
    or (select count(*) from public.application_status_history) <> 1 then
    raise exception 'Duplicate create';
  end if;

  select updated_at into version from public.applications where id = app_id;
  begin
    perform public.save_application('New company', 'Developer', 'interview', 'hybrid', current_date,
      p_id => app_id, p_version => version, p_follow_up => current_date + 5, p_interview => date '2099-01-01');
    raise exception 'Expected a failed interview write';
  exception when sqlstate '22023' then null;
  end;
  if (select status from public.applications where id = app_id) <> 'applied'
    or (select count(*) from public.companies) <> 1
    or (select count(*) from public.application_status_history) <> 1
    or (select due_on from public.tasks) <> current_date + 1
    or (select scheduled_on from public.interviews) <> current_date + 2 then
    raise exception 'Partial save';
  end if;

  perform public.save_application(' acme ', 'Engineer', 'interview', 'remote', current_date,
    p_id => app_id, p_version => version, p_follow_up => current_date + 3, p_interview => current_date + 4);
  begin
    perform public.save_application('ACME', 'Engineer', 'offer', 'remote', current_date,
      p_id => app_id, p_version => version);
    raise exception 'Stale edit succeeded';
  exception when serialization_failure then null;
  end;
  select updated_at into version from public.applications where id = app_id;
  insert into public.tasks (application_id, title, due_on) values (app_id, 'Other task', current_date);
  insert into public.interviews (application_id, round_name, scheduled_on) values (app_id, 'Other round', current_date);
  perform public.save_application('ACME', 'Engineer', 'interview', 'remote', current_date,
    p_id => app_id, p_version => version);
  if (select count(*) from public.companies) <> 1
    or (select count(*) from public.application_status_history) <> 2
    or (select title from public.tasks) <> 'Other task'
    or (select round_name from public.interviews) <> 'Other round' then
    raise exception 'Company reuse, duplicate history or unrelated dates';
  end if;

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  begin
    perform public.save_application('ACME', 'Engineer', 'rejected', 'remote', current_date,
      p_id => app_id, p_version => version);
    raise exception 'Cross-account edit succeeded';
  exception when serialization_failure then null;
  end;
  if exists (select from public.application_status_history where application_id = app_id)
    or exists (select from public.tasks where application_id = app_id)
    or exists (select from public.interviews where application_id = app_id) then
    raise exception 'Cross-account reads succeeded';
  end if;
end;
$$;
rollback;
