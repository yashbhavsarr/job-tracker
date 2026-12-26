begin;

-- Keep the original composite owner/application FK, RLS and pending-date indexes.
alter table public.tasks
  alter column application_id drop not null,
  add column description text check (length(description) <= 4000),
  add column category text not null default 'general'
    check (category in ('follow-up', 'interview preparation', 'assessment', 'networking', 'general')),
  add column due_at timestamptz,
  add column create_request_id uuid;
grant insert (description, category, due_at, create_request_id) on public.tasks to authenticated;
grant update (description, category, due_at, application_id) on public.tasks to authenticated;

create unique index tasks_create_request_key on public.tasks (user_id, create_request_id)
  where create_request_id is not null;
create unique index tasks_managed_pending_key on public.tasks (user_id, application_id)
  where title = 'JobTrack · Application follow-up' and completed_at is null;

-- The application save RPC still owns the reserved title and writes date-only follow-ups.
create function jobtrack_private.guard_task() returns trigger
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare
  managed constant text := 'JobTrack · Application follow-up';
begin
  if tg_op = 'UPDATE' then
    if (old.title = managed or new.title = managed) and
       (old.title <> new.title or old.application_id is distinct from new.application_id) then
      raise exception 'Managed follow-up identity is fixed' using errcode = '23514';
    end if;
    if old.due_on <> new.due_on and old.due_at is not distinct from new.due_at then
      new.due_at := null;
    end if;
  end if;
  if new.title = managed then
    if new.application_id is null or new.create_request_id is not null then
      raise exception 'Reserved follow-up' using errcode = '23514';
    end if;
    new.category := 'follow-up';
  end if;
  return new;
end;
$$;
revoke all on function jobtrack_private.guard_task() from public, anon, authenticated;
create trigger task_identity before insert or update on public.tasks
  for each row execute function jobtrack_private.guard_task();

update public.tasks set category = 'follow-up' where title = 'JobTrack · Application follow-up';

-- Invalidate an open application editor when the managed date or completion changes.
create function jobtrack_private.touch_follow_up_parent() returns trigger
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.title = 'JobTrack · Application follow-up' then
      update public.applications set role = role where user_id = old.user_id and id = old.application_id;
    end if;
  elsif new.title = 'JobTrack · Application follow-up' then
    update public.applications set role = role where user_id = new.user_id and id = new.application_id;
  end if;
  return null;
end;
$$;
revoke all on function jobtrack_private.touch_follow_up_parent() from public, anon, authenticated;
create trigger task_follow_up_parent after insert or update or delete on public.tasks
  for each row execute function jobtrack_private.touch_follow_up_parent();
commit;
