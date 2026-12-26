-- Disposable PostgreSQL only, following the Phase 8 migration.
begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare
  app uuid;
  stamp timestamptz;
  managed uuid;
  request_id uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  insert into public.tasks(title, due_on, create_request_id) values ('Standalone', current_date, request_id);
  begin
    insert into public.tasks(title, due_on, create_request_id) values ('Duplicate', current_date, request_id);
    raise exception 'Duplicate request accepted';
  exception when unique_violation then null;
  end;
  app := public.save_application('Acme', 'Role', 'applied', 'remote', current_date,
    p_request_id => gen_random_uuid(), p_follow_up => current_date + 1);
  select id into strict managed from public.tasks where application_id = app and category = 'follow-up';
  insert into public.tasks(application_id, title, category, due_on) values (app, 'Independent', 'follow-up', current_date + 3);
  select updated_at into stamp from public.applications where id = app;
  update public.tasks set due_on = current_date + 2 where id = managed;
  begin
    perform public.save_application('Acme', 'Role', 'applied', 'remote', current_date,
      p_id => app, p_version => stamp, p_follow_up => current_date + 1);
    raise exception 'Stale follow-up overwritten';
  exception when serialization_failure then null;
  end;
  update public.tasks set completed_at = now() where id = managed;
  select updated_at into stamp from public.applications where id = app;
  perform public.save_application('Acme', 'Role', 'applied', 'remote', current_date,
    p_id => app, p_version => stamp, p_follow_up => current_date + 4);
  begin
    update public.tasks set completed_at = null where id = managed;
    raise exception 'Duplicate pending follow-up';
  exception when unique_violation then null;
  end;
  if (select count(*) from public.tasks where application_id = app) <> 3
    or (select count(*) from public.application_status_history) <> 1
    or not exists (select from public.tasks where title = 'Independent' and due_on = current_date + 3)
    or not exists (select from public.tasks where id = managed and completed_at is not null) then
    raise exception 'Unrelated task or history changed';
  end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  if exists (select from public.tasks) then raise exception 'Cross-user visibility'; end if;
  begin
    insert into public.tasks(application_id, title, due_on) values (app, 'Foreign', current_date);
    raise exception 'Cross-owner link accepted';
  exception when foreign_key_violation then null;
  end;
end;
$$;
rollback;
