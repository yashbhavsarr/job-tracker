begin;

alter table public.user_settings
  add column reminder_categories text[] not null default array['follow-up','preparation','post-interview','stale','overdue']
    check (reminder_categories <@ array['follow-up','preparation','post-interview','stale','overdue']::text[]
      and array_position(reminder_categories, null) is null and cardinality(reminder_categories) <= 5),
  add column follow_up_days integer not null default 7 check (follow_up_days between 1 and 30),
  add column stale_days integer not null default 14 check (stale_days between 1 and 90);
grant update (reminder_categories, follow_up_days, stale_days) on public.user_settings to authenticated;

create table public.reminder_state (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  occurrence_key text not null check (length(occurrence_key) <= 200 and occurrence_key ~ '^(task|interview|round|application):[0-9a-f-]{36}:[0-9]+(:[0-9a-f-]{36}:[0-9]+)?$' and split_part(occurrence_key, ':', 2)::uuid is not null),
  is_read boolean not null default false,
  dismissed boolean not null default false,
  snoozed_until timestamptz,
  primary key (user_id, occurrence_key)
);
alter table public.reminder_state enable row level security;
revoke all on public.reminder_state from public, anon, authenticated;
grant select on public.reminder_state to authenticated;
grant insert (user_id, occurrence_key, is_read, dismissed, snoozed_until) on public.reminder_state to authenticated;
grant update (user_id, occurrence_key, is_read, dismissed, snoozed_until) on public.reminder_state to authenticated;
create policy reminder_state_read on public.reminder_state for select to authenticated
  using (user_id = (select auth.uid()));
create policy reminder_state_insert on public.reminder_state for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy reminder_state_update on public.reminder_state for update to authenticated
  using (user_id = (select auth.uid()) and not dismissed) with check (user_id = (select auth.uid()));

-- Track real transitions, not metadata edits. No timestamps are invented for legacy interviews.
alter table public.interviews add column completed_at timestamptz,
  add column reminder_revision bigint not null default 0;
alter table public.tasks add column reminder_revision bigint not null default 0;

create function jobtrack_private.reminder_events() returns trigger
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $body$
begin
  if tg_table_name = 'tasks' then
    if old.due_on is distinct from new.due_on or old.due_at is distinct from new.due_at
        or (old.completed_at is not null and new.completed_at is null) then
      new.reminder_revision := old.reminder_revision + 1;
    end if;
  else
    if tg_op = 'INSERT' then
      if new.outcome in ('completed','passed','failed') then new.completed_at := clock_timestamp(); end if;
    else
      if old.outcome is distinct from new.outcome or old.scheduled_on is distinct from new.scheduled_on
          or old.scheduled_at is distinct from new.scheduled_at then
        new.reminder_revision := old.reminder_revision + 1;
      end if;
      if new.outcome in ('completed','passed','failed') then
        if old.outcome not in ('completed','passed','failed') then new.completed_at := clock_timestamp(); end if;
      else
        new.completed_at := null;
      end if;
    end if;
  end if;
  return new;
end;
$body$;
revoke all on function jobtrack_private.reminder_events() from public, anon, authenticated;
create trigger task_reminder_event before update on public.tasks
  for each row execute function jobtrack_private.reminder_events();
create trigger interview_reminder_event before insert or update on public.interviews
  for each row execute function jobtrack_private.reminder_events();
-- Remove only interaction state for a deleted source, including test fixtures.
grant delete on public.reminder_state to authenticated;
create index reminder_state_source on public.reminder_state (user_id, split_part(occurrence_key, ':', 2));
create policy reminder_state_cleanup on public.reminder_state for delete to authenticated
  using (user_id = (select auth.uid()) and not exists (
    select 1 from public.applications where id = split_part(occurrence_key, ':', 2)::uuid
  ) and not exists (
    select 1 from public.tasks where id = split_part(occurrence_key, ':', 2)::uuid
  ) and not exists (
    select 1 from public.interviews where id = split_part(occurrence_key, ':', 2)::uuid
  ));
create function jobtrack_private.clear_reminder_state() returns trigger
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $body$
begin
  delete from public.reminder_state where user_id = old.user_id
    and split_part(occurrence_key, ':', 2) = old.id::text;
  return old;
end;
$body$;
revoke all on function jobtrack_private.clear_reminder_state() from public, anon, authenticated;
create trigger application_reminder_cleanup after delete on public.applications
  for each row execute function jobtrack_private.clear_reminder_state();
create trigger interview_reminder_cleanup after delete on public.interviews
  for each row execute function jobtrack_private.clear_reminder_state();
create trigger task_reminder_cleanup after delete on public.tasks
  for each row execute function jobtrack_private.clear_reminder_state();
commit;
