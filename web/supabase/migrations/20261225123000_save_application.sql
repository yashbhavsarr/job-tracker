begin;

-- A retry of the same create request must not insert a second application.
alter table public.applications add column create_request_id uuid;
create unique index applications_create_request_key
  on public.applications (user_id, create_request_id) where create_request_id is not null;
grant insert (create_request_id) on public.applications to authenticated;

create function public.save_application(
  p_company text, p_role text, p_status public.application_status, p_work_mode text, p_date date,
  p_id uuid default null, p_version timestamptz default null, p_request_id uuid default null,
  p_location text default null, p_url text default null, p_description text default null,
  p_notes text default null, p_salary_min numeric default null, p_salary_max numeric default null,
  p_follow_up date default null, p_interview date default null
) returns uuid
language plpgsql security invoker set search_path = pg_catalog, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  app public.applications%rowtype;
  company uuid;
  task_id uuid;
  interview_id uuid;
  follow_up_title constant text := 'JobTrack · Application follow-up';
  interview_round constant text := 'JobTrack · Application interview';
begin
  if owner_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_date is null or p_date > current_date or p_status is null or p_work_mode is null
    or (p_id is null and (p_request_id is null or p_version is not null))
    or (p_id is not null and (p_request_id is not null or p_version is null)) then
    raise exception 'Invalid application input' using errcode = '22023';
  end if;

  if p_id is null then
    -- Serialize retries before resolving the company, including concurrent requests.
    perform pg_advisory_xact_lock(hashtextextended(owner_id::text || ':' || p_request_id::text, 0));
    select id into app.id from public.applications
      where user_id = owner_id and create_request_id = p_request_id;
    if found then return app.id; end if;
  else
    select * into app from public.applications
      where user_id = owner_id and id = p_id for update;
    if not found or app.updated_at is distinct from p_version then
      raise exception 'Application changed or unavailable' using errcode = '40001';
    end if;
  end if;

  insert into public.companies (user_id, name) values (owner_id, btrim(p_company))
    on conflict (user_id, lower(btrim(name))) do nothing returning id into company;
  if company is null then
    select id into strict company from public.companies
      where user_id = owner_id and lower(btrim(name)) = lower(btrim(p_company));
  end if;
  if app.recruiter_id is not null and app.company_id <> company then
    raise exception 'Recruiter belongs to the original company' using errcode = '23503';
  end if;

  if p_status = 'saved' then app.saved_on := p_date;
  else app.applied_on := p_date;
  end if;

  if p_id is null then
    insert into public.applications (
      user_id, create_request_id, company_id, role, status, work_mode, saved_on, applied_on,
      location, posting_url, description, notes, salary_min_usd, salary_max_usd
    ) values (
      owner_id, p_request_id, company, btrim(p_role), p_status, p_work_mode, app.saved_on, app.applied_on,
      p_location, p_url, p_description, p_notes, p_salary_min, p_salary_max
    ) returning id into p_id;
  else
    update public.applications set
      company_id = company, role = btrim(p_role), status = p_status, work_mode = p_work_mode,
      saved_on = app.saved_on, applied_on = app.applied_on, location = p_location,
      posting_url = p_url, description = p_description, notes = p_notes,
      salary_min_usd = p_salary_min, salary_max_usd = p_salary_max
    where user_id = owner_id and id = p_id;
  end if;

  -- Only the editor's own pending records are managed. Ambiguous duplicates fail the whole save.
  task_id := (select id from public.tasks where user_id = owner_id and application_id = p_id
    and title = follow_up_title and completed_at is null for update);
  if p_follow_up is null then
    delete from public.tasks where user_id = owner_id and application_id = p_id and id = task_id;
  elsif task_id is null then
    insert into public.tasks (user_id, application_id, title, due_on)
      values (owner_id, p_id, follow_up_title, p_follow_up);
  else
    update public.tasks set due_on = p_follow_up
      where user_id = owner_id and application_id = p_id and id = task_id and due_on <> p_follow_up;
  end if;

  interview_id := (select id from public.interviews where user_id = owner_id and application_id = p_id
    and round_name = interview_round and outcome = 'scheduled' and scheduled_at is null for update);
  if p_interview is null then
    delete from public.interviews where user_id = owner_id and application_id = p_id and id = interview_id;
  elsif interview_id is null then
    insert into public.interviews (user_id, application_id, round_name, scheduled_on)
      values (owner_id, p_id, interview_round, p_interview);
  else
    update public.interviews set scheduled_on = p_interview
      where user_id = owner_id and application_id = p_id and id = interview_id and scheduled_on <> p_interview;
  end if;
  return p_id;
end;
$$;

revoke all on function public.save_application from public, anon, authenticated;
grant execute on function public.save_application to authenticated;

commit;
