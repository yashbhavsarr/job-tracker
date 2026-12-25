-- Disposable local PostgreSQL only. Apply all three migrations before running.
begin;
insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare
  app_id uuid;
  version timestamptz;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  app_id := public.save_application('Acme', 'Engineer', 'applied', 'remote', current_date,
    p_request_id => gen_random_uuid(), p_interview => current_date + 1);
  insert into public.interviews (application_id, round_name, scheduled_at, outcome, notes)
    values (app_id, 'Technical', '2030-01-10 12:00:00+00', 'passed', 'Keep these notes');
  insert into public.interviews (application_id, round_name, scheduled_on)
    values (app_id, 'Final', current_date + 3);
  begin
    insert into public.interviews (application_id, round_name, scheduled_at)
      values (app_id, ' technical ', '2030-01-10 17:30:00+05:30');
    raise exception 'Duplicate timed interview accepted';
  exception when unique_violation then null;
  end;
  begin
    insert into public.interviews (application_id, round_name, scheduled_on)
      values (app_id, 'Application interview', current_date + 1);
    raise exception 'Duplicate application interview accepted';
  exception when unique_violation then null;
  end;
  update public.interviews set outcome = 'cancelled' where round_name = 'Final';
  insert into public.interviews (application_id, round_name, scheduled_on)
    values (app_id, 'Final', current_date + 3);
  select updated_at into version from public.applications where id = app_id;
  perform public.save_application('Acme', 'Engineer', 'applied', 'remote', current_date,
    p_id => app_id, p_version => version, p_interview => current_date + 4);
  if (select count(*) from public.interviews) <> 4
    or not exists (select from public.interviews where round_name = 'Technical' and outcome = 'passed'
      and notes = 'Keep these notes' and scheduled_at = '2030-01-10 12:00:00+00')
    or not exists (select from public.interviews where round_name = 'JobTrack · Application interview'
      and scheduled_on = current_date + 4)
    or (select count(*) from public.application_status_history) <> 1 then
    raise exception 'Application edit changed independent interviews or history';
  end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  if exists (select from public.interviews where application_id = app_id) then
    raise exception 'Cross-account read';
  end if;
  begin
    insert into public.interviews (application_id, round_name, scheduled_on)
      values (app_id, 'Other', current_date);
    raise exception 'Cross-account booking';
  exception when foreign_key_violation then null;
  end;
end;
$$;
rollback;
