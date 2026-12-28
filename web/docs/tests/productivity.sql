-- Run only on a disposable database with all migrations applied.
begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare
  owner uuid := '00000000-0000-4000-8000-000000000001';
  request_id uuid := gen_random_uuid();
  app uuid;
  stamp timestamptz;
begin
  perform set_config('request.jwt.claim.sub', owner::text, true);
  insert into public.application_templates(name,company,role,location,work_mode,description)
    values ('Personal','Acme','Engineer','','Remote','');
  app := public.save_application_with_source('Acme','Engineer','applied','remote',current_date,
    p_request_id => request_id, p_source => 'Indeed');
  select updated_at into stamp from public.applications where id = app;
  perform public.save_application_with_source('Acme','Engineer','applied','remote',current_date,
    p_request_id => request_id, p_source => 'Other');
  if (select source from public.applications where id = app) <> 'Indeed' then raise exception 'Retry changed source'; end if;
  begin
    perform public.save_application_with_source('Acme','Engineer','interview','remote',current_date,
      p_id => app, p_version => stamp, p_source => 'Bad');
    raise exception 'Invalid source accepted';
  exception when check_violation then null;
  end;
  if (select count(*) from public.application_status_history where application_id = app) <> 1 then raise exception 'History rollback failed'; end if;
  perform public.save_application_with_source('Acme','Engineer','applied','remote',current_date,
    p_id => app, p_version => stamp, p_source => 'Referral');
  begin
    perform public.save_application_with_source('Acme','Engineer','applied','remote',current_date,
      p_id => app, p_version => stamp, p_source => 'Other');
    raise exception 'Stale save accepted';
  exception when serialization_failure then null;
  end;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  if exists (select 1 from public.application_templates) then raise exception 'Template leak'; end if;
  update public.application_templates set name = 'Wrong';
  if found then raise exception 'Cross-user template update'; end if;
  delete from public.application_templates;
  if found then raise exception 'Cross-user template deletion'; end if;
  if exists (select 1 from public.applications where id = app) then raise exception 'Application leak'; end if;
end $$;
rollback;
