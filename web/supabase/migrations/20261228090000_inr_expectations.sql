begin;
alter table public.applications
  add column salary_min_inr numeric(14,2),
  add column salary_max_inr numeric(14,2),
  add constraint salary_one_currency check (
    num_nonnulls(salary_min_usd, salary_max_usd) = 0 or num_nonnulls(salary_min_inr, salary_max_inr) = 0),
  add constraint salary_inr_range check (
    salary_min_inr between 0 and 999999999999.99 and salary_max_inr between 0 and 999999999999.99
    and salary_min_inr <= salary_max_inr);
alter table public.application_templates
  add column salary_min_inr numeric(14,2),
  add column salary_max_inr numeric(14,2),
  add constraint template_inr_range check (
    salary_min_inr between 0 and 999999999999.99 and salary_max_inr between 0 and 999999999999.99
    and salary_min_inr <= salary_max_inr);
grant update (salary_min_inr, salary_max_inr) on public.applications to authenticated;
grant insert (salary_min_inr, salary_max_inr), update (salary_min_inr, salary_max_inr)
  on public.application_templates to authenticated;

-- The legacy RPC handles USD and all existing related writes. INR never enters its USD arguments.
create function public.save_application_inr(
  p_company text, p_role text, p_status public.application_status, p_work_mode text, p_date date,
  p_id uuid default null, p_version timestamptz default null, p_request_id uuid default null,
  p_location text default null, p_url text default null, p_description text default null,
  p_notes text default null, p_salary_min numeric default null, p_salary_max numeric default null,
  p_follow_up date default null, p_interview date default null, p_recruiter_id uuid default null,
  p_change_recruiter boolean default false, p_resume_id uuid default null,
  p_change_resume boolean default false, p_source text default null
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
  app_id := public.save_application_with_source(
    p_company, p_role, p_status, p_work_mode, p_date, p_id, p_version, p_request_id,
    p_location, p_url, p_description, p_notes, null, null, p_follow_up, p_interview,
    p_recruiter_id, p_change_recruiter, p_resume_id, p_change_resume, p_source);
  update public.applications set salary_min_inr = p_salary_min, salary_max_inr = p_salary_max
    where user_id = owner_id and id = app_id
      and (salary_min_inr, salary_max_inr) is distinct from (p_salary_min, p_salary_max);
  return app_id;
end;
$$;
revoke all on function public.save_application_inr from public, anon, authenticated;
grant execute on function public.save_application_inr to authenticated;
commit;
