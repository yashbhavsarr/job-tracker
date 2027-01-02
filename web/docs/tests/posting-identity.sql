-- Disposable database only, after all migrations.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare
  request_id uuid := gen_random_uuid();
  first_app uuid;
  second_app uuid;
  stamp timestamptz;
  employer uuid;
  violated_constraint text;
  sample record;
  actual text;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  if has_column_privilege('authenticated', 'public.applications', 'posting_identity', 'INSERT')
    or has_column_privilege('authenticated', 'public.applications', 'posting_identity', 'UPDATE') then
    raise exception 'Derived identity is client-writable';
  end if;
  first_app := public.save_application_inr('Acme','Engineer','saved','remote',current_date,
    p_request_id => request_id, p_url => 'https://linkedin.com/jobs/view/123');
  if (select posting_identity from public.applications where id = first_app) is distinct from 'linkedin:123'
    or public.save_application_inr('Acme','Engineer','saved','remote',current_date,
      p_request_id => request_id, p_url => 'https://linkedin.com/jobs/view/123') <> first_app then
    raise exception 'Identity or idempotent retry failed';
  end if;

  begin
    perform public.save_application_inr('Different company','Another title','applied','remote',current_date,
      p_request_id => gen_random_uuid(), p_url => 'https://www.linkedin.com/jobs/view/job-title-123/?tracking=1#top');
    raise exception 'Duplicate accepted';
  exception when unique_violation then
    get stacked diagnostics violated_constraint = constraint_name;
    if violated_constraint <> 'applications_owner_posting_key' then raise; end if;
  end;
  if (select count(*) from public.applications) <> 1 or (select count(*) from public.companies) <> 1
    or (select count(*) from public.application_status_history) <> 1 then raise exception 'Partial duplicate save'; end if;

  second_app := public.save_application_inr('Acme','Another title','saved','remote',current_date,
    p_request_id => gen_random_uuid(), p_url => 'https://linkedin.com/jobs/view/124');
  select updated_at into stamp from public.applications where id = second_app;
  begin
    perform public.save_application_inr('Acme','Another title','applied','remote',current_date,
      p_id => second_app, p_version => stamp, p_url => 'https://linkedin.com/jobs/view/123');
    raise exception 'Duplicate edit accepted';
  exception when unique_violation then null;
  end;
  if (select posting_identity from public.applications where id = second_app) is distinct from 'linkedin:124'
    or (select status from public.applications where id = second_app) <> 'saved' then
    raise exception 'Duplicate edit was not rolled back';
  end if;

  select id into employer from public.companies where name = 'Acme';
  for sample in select * from (values
    ('https://www.indeed.co.in/viewjob?from=search&jk=ABCDEF0123456789', 'indeed:abcdef0123456789'),
    ('https://in.indeed.com/viewjob?jk=0123456789abcdef', 'indeed:0123456789abcdef'),
    ('https://in.indeed.com.evil.test/viewjob?jk=0123456789abcdef', null),
    ('https://in.indeed.com/jobs?vjk=0123456789abcdef', null),
    ('https://job-boards.greenhouse.io/acme/jobs/987?gh_src=x', 'greenhouse:acme:987'),
    ('https://jobs.lever.co/acme/12345678-1234-1234-1234-123456789ABC', 'lever:jobs.lever.co:acme:12345678-1234-1234-1234-123456789abc'),
    ('https://in.jooble.org/jdp/-987?ref=one', 'jooble:-987'),
    ('https://himalayas.app/companies/acme/jobs/developer/apply', 'himalayas:acme:developer'),
    ('https://jobs.ashbyhq.com/acme/12345678-1234-1234-1234-123456789ABC/application', 'ashby:acme:12345678-1234-1234-1234-123456789abc'),
    ('http://jooble.org/jdp/-987', null),
    ('https://example.com/careers', null),
    ('https://example.com/careers', null),
    ('https://linkedin.com.example.org/jobs/view/123', null),
    ('https://user@linkedin.com/jobs/view/123', null),
    ('https://indeed.com/viewjob?jk=abcdef0123456789&jk=0123456789abcdef', null),
    ('https://indeed.com/viewjob?redirect=https://site.example/?jk=abcdef0123456789', null)
  ) as t(url, expected) loop
    insert into public.applications(company_id, role, saved_on, posting_url)
      values (employer, 'Direct write test', current_date, sample.url)
      returning posting_identity into actual;
    if actual is distinct from sample.expected then raise exception 'Unexpected identity for %: %', sample.url, actual; end if;
  end loop;

  begin
    insert into public.applications(company_id, role, saved_on, posting_url)
      values (employer, 'Duplicate Jooble', current_date, 'https://jooble.org/jdp/-987?ref=two');
    raise exception 'Duplicate Jooble accepted';
  exception when unique_violation then
    get stacked diagnostics violated_constraint = constraint_name;
    if violated_constraint <> 'applications_owner_posting_key' then raise; end if;
  end;
  begin
    insert into public.applications(company_id, role, saved_on, posting_url)
      values (employer, 'Duplicate Indeed India', current_date, 'https://in.indeed.com/viewjob?jk=ABCDEF0123456789&ref=two');
    raise exception 'Duplicate Indeed India accepted';
  exception when unique_violation then
    get stacked diagnostics violated_constraint = constraint_name;
    if violated_constraint <> 'applications_owner_posting_key' then raise; end if;
  end;
  update public.applications set posting_url = null where id = second_app;
  if (select posting_identity from public.applications where id = second_app) is not null then
    raise exception 'Released URL retained identity';
  end if;
  perform public.save_application_inr('Acme','New vacancy','saved','remote',current_date,
    p_request_id => gen_random_uuid(), p_url => 'https://linkedin.com/jobs/view/124');

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  if exists (select from public.applications where id = first_app) then raise exception 'Cross-owner read'; end if;
  perform public.save_application_inr('Acme','Engineer','saved','remote',current_date,
    p_request_id => gen_random_uuid(), p_url => 'https://linkedin.com/jobs/view/123');
  if (select count(*) from public.applications) <> 1 then raise exception 'Cross-owner identity conflict'; end if;
end;
$$;
rollback;
