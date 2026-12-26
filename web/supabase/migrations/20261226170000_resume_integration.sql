begin;

alter table public.resumes add column is_default boolean not null default false,
  add constraint resumes_default_available check (not is_default or not deleting);
create unique index resumes_one_default on public.resumes (user_id) where is_default;
grant update (is_default) on public.resumes to authenticated;

create function public.set_default_resume(p_id uuid, p_enabled boolean)
returns void language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null or p_enabled is null then raise exception 'Invalid request' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text || ':resume-default', 0));
  perform 1 from public.resumes where user_id = owner_id and id = p_id and not deleting for update;
  if not found then raise exception 'Résumé unavailable' using errcode = '23503'; end if;
  if p_enabled then
    update public.resumes set is_default = false where user_id = owner_id and is_default and id <> p_id;
  end if;
  update public.resumes set is_default = p_enabled
    where user_id = owner_id and id = p_id and is_default is distinct from p_enabled;
end;
$$;

-- Only explicit link changes use this wrapper. Keep the original RPCs and replay semantics.
create function public.save_application_with_resume(
  p_company text, p_role text, p_status public.application_status, p_work_mode text, p_date date,
  p_id uuid default null, p_version timestamptz default null, p_request_id uuid default null,
  p_location text default null, p_url text default null, p_description text default null,
  p_notes text default null, p_salary_min numeric default null, p_salary_max numeric default null,
  p_follow_up date default null, p_interview date default null, p_recruiter_id uuid default null,
  p_change_recruiter boolean default false, p_resume_id uuid default null
) returns uuid
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare
  owner_id uuid := auth.uid();
  app_id uuid;
begin
  if owner_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_id is null and p_request_id is not null and p_version is null then
    perform pg_advisory_xact_lock(hashtextextended(owner_id::text || ':' || p_request_id::text, 0));
    select id into app_id from public.applications where user_id = owner_id and create_request_id = p_request_id;
    if found then return app_id; end if;
  end if;
  if p_change_recruiter then
    app_id := public.save_application_with_recruiter(
      p_company, p_role, p_status, p_work_mode, p_date, p_id, p_version, p_request_id,
      p_location, p_url, p_description, p_notes, p_salary_min, p_salary_max, p_follow_up, p_interview, p_recruiter_id
    );
  else
    app_id := public.save_application(
      p_company, p_role, p_status, p_work_mode, p_date, p_id, p_version, p_request_id,
      p_location, p_url, p_description, p_notes, p_salary_min, p_salary_max, p_follow_up, p_interview
    );
  end if;
  -- The existing ownership FK and deletion guard validate the selected version under lock.
  update public.applications set resume_id = p_resume_id
    where user_id = owner_id and id = app_id and resume_id is distinct from p_resume_id;
  return app_id;
end;
$$;

revoke all on function public.set_default_resume from public, anon, authenticated;
revoke all on function public.save_application_with_resume from public, anon, authenticated;
grant execute on function public.set_default_resume to authenticated;
grant execute on function public.save_application_with_resume to authenticated;
commit;
