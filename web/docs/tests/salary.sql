-- Disposable PostgreSQL only.
begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare
  app uuid;
  stamp timestamptz;
  req uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
  app := public.save_application_with_source('Acme','Engineer','applied','remote',current_date,
    p_request_id => req, p_salary_min => 80000);
  select updated_at into strict stamp from public.applications where id = app and salary_min_usd = 80000 and salary_min_inr is null;
  begin
    update public.applications set salary_min_inr = 1 where id = app;
    raise exception 'Mixed currencies accepted';
  exception when check_violation then null;
  end;
  perform public.save_application_inr('Acme','Engineer','applied','remote',current_date,
    p_id => app, p_version => stamp, p_salary_min => 600000);
  perform public.save_application_inr('Acme','Engineer','applied','remote',current_date,
    p_request_id => req, p_salary_min => 1);
  select updated_at into strict stamp from public.applications where id = app and salary_min_usd is null and salary_min_inr = 600000;
  begin
    insert into public.application_templates(name,company,role,location,work_mode,description,salary_max_inr)
      values ('Personal','Acme','Engineer','','Remote','',-1);
    raise exception 'Negative salary accepted';
  exception when check_violation then null;
  end;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
  update public.applications set salary_max_inr = 800000 where id = app;
  if found then raise exception 'Cross-owner edit'; end if;
end $$;
rollback;
