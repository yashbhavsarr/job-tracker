-- Disposable PostgreSQL only, after the Phase 6 migration.
begin;
insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare
  contact uuid;
  other uuid;
  app uuid;
  request_id uuid := gen_random_uuid();
  app_request uuid := gen_random_uuid();
  version timestamptz;
begin
  if has_function_privilege('anon', 'public.create_recruiter'::regproc, 'execute')
    or has_function_privilege('anon', 'public.save_application_with_recruiter'::regproc, 'execute') then
    raise exception 'Anonymous RPC access';
  end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  contact := public.create_recruiter('Acme', 'Recruiter', request_id, p_email => ' Person@EXAMPLE.org ',
    p_linkedin_url => 'https://www.linkedin.com/in/example', p_designation => 'Hiring manager');
  if public.create_recruiter('Acme', 'Recruiter', request_id) <> contact
    or (select count(*) from public.recruiters) <> 1
    or (select email from public.recruiters where id = contact) <> 'person@example.org' then
    raise exception 'Contact retry or normalization failed';
  end if;
  app := public.save_application_with_recruiter(' acme ', 'Engineer', 'applied', 'remote', current_date,
    p_request_id => app_request, p_recruiter_id => contact, p_interview => current_date + 2);
  perform public.save_application_with_recruiter('Acme', 'Engineer', 'applied', 'remote', current_date,
    p_request_id => app_request);
  if (select recruiter_id from public.applications where id = app) is distinct from contact
    or (select count(*) from public.companies) <> 1
    or (select count(*) from public.application_status_history) <> 1
    or (select count(*) from public.interviews) <> 1 then
    raise exception 'Application retry changed data';
  end if;
  select updated_at into version from public.applications where id = app;
  begin
    perform public.save_application_with_recruiter('Different', 'Other', 'offer', 'remote', current_date,
      p_request_id => gen_random_uuid(), p_recruiter_id => contact);
    raise exception 'Cross-company association accepted';
  exception when foreign_key_violation then null;
  end;
  if (select count(*) from public.companies) <> 1 or (select count(*) from public.applications) <> 1 then
    raise exception 'Failed link left partial data';
  end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  other := public.create_recruiter('Acme', 'Other', gen_random_uuid());
  begin
    perform public.save_application_with_recruiter('Acme', 'Engineer', 'applied', 'remote', current_date,
      p_request_id => gen_random_uuid(), p_recruiter_id => contact);
    raise exception 'Cross-owner link accepted';
  exception when foreign_key_violation then null;
  end;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  begin
    perform public.save_application_with_recruiter('Acme', 'Engineer', 'offer', 'remote', current_date,
      p_id => app, p_version => version, p_recruiter_id => other);
    raise exception 'Foreign recruiter accepted on edit';
  exception when foreign_key_violation then null;
  end;
  if (select status from public.applications where id = app) <> 'applied'
    or (select count(*) from public.interviews) <> 1 then
    raise exception 'Failed edit removed related data';
  end if;
  delete from public.recruiters where id = contact;
  if not exists (select from public.applications where id = app and recruiter_id is null)
    or (select count(*) from public.companies) <> 1 then
    raise exception 'Contact deletion removed an application or company';
  end if;
end;
$$;
rollback;
