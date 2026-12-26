-- Disposable local PostgreSQL only.
begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare
  owner uuid := '00000000-0000-4000-8000-000000000001';
  task uuid;
  app uuid;
  key text;
  stamp timestamptz;
begin
  perform set_config('request.jwt.claim.sub', owner::text, true);
  insert into public.user_settings(user_id) values (owner);
  update public.user_settings set follow_up_days = 3, reminder_categories = array['overdue'];
  begin
    update public.user_settings set stale_days = 0;
    raise exception 'Invalid threshold accepted';
  exception when check_violation then null;
  end;
  insert into public.tasks(title, due_on) values ('Call', current_date - 1) returning id into task;
  key := 'task:' || task || ':0';
  insert into public.reminder_state(occurrence_key, is_read) values (key, true);
  insert into public.reminder_state(user_id, occurrence_key, snoozed_until) values (owner, key, now() + interval '1 day')
    on conflict (user_id, occurrence_key) do update set user_id = excluded.user_id,
      occurrence_key = excluded.occurrence_key, snoozed_until = excluded.snoozed_until;
  if not exists (select 1 from public.reminder_state where is_read and snoozed_until > now()) then
    raise exception 'Lost read state';
  end if;
  update public.reminder_state set dismissed = true;
  delete from public.reminder_state;
  if not exists (select 1 from public.reminder_state where dismissed) then raise exception 'Lost dismissal'; end if;
  update public.tasks set title = 'Send message' where id = task;
  if (select reminder_revision from public.tasks where id = task) <> 0 then raise exception 'Metadata created event'; end if;
  update public.tasks set completed_at = now() where id = task;
  update public.tasks set completed_at = null where id = task;
  if (select reminder_revision from public.tasks where id = task) <> 1 then raise exception 'Reopen missed'; end if;
  app := public.save_application('Acme', 'Role', 'applied', 'remote', current_date, p_request_id => gen_random_uuid());
  insert into public.interviews(application_id, round_name, scheduled_on) values (app, 'Screen', current_date);
  update public.interviews set outcome = 'completed' where application_id = app returning completed_at into stamp;
  update public.interviews set notes = 'Notes' where application_id = app;
  if stamp is null or not exists (select 1 from public.interviews where completed_at = stamp and reminder_revision = 1)
    then raise exception 'Completion event lost'; end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  if exists (select 1 from public.reminder_state) then raise exception 'Cross-account read'; end if;
  begin
    insert into public.reminder_state(user_id, occurrence_key) values (owner, key);
    raise exception 'Cross-account insert';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', owner::text, true);
  delete from public.tasks where id = task;
  if exists (select 1 from public.reminder_state) then raise exception 'State cleanup failed'; end if;
end $$;
rollback;
