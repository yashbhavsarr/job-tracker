begin;
alter table public.applications add column source text
  check (source in ('LinkedIn','Indeed','Naukri','Company website','Referral','Recruiter','Other'));
grant insert (source), update (source) on public.applications to authenticated;

create table public.application_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  company text not null check (length(btrim(company)) between 1 and 120),
  role text not null check (length(btrim(role)) between 1 and 120),
  location text not null check (length(location) <= 120),
  work_mode text not null check (work_mode in ('Remote','Hybrid','On-site')),
  source text check (source in ('LinkedIn','Indeed','Naukri','Company website','Referral','Recruiter','Other')),
  description text not null check (length(description) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index template_owner_name on public.application_templates(user_id, lower(btrim(name)));
alter table public.application_templates enable row level security;
revoke all on public.application_templates from public, anon, authenticated;
grant select, delete on public.application_templates to authenticated;
grant insert (name,company,role,location,work_mode,source,description),
  update (name,company,role,location,work_mode,source,description) on public.application_templates to authenticated;
create policy template_owner on public.application_templates for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create trigger templates_touch before update on public.application_templates
  for each row execute function jobtrack_private.touch_updated_at();

create function public.save_application_with_source(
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
  if p_change_resume then
    app_id := public.save_application_with_resume(
      p_company, p_role, p_status, p_work_mode, p_date, p_id, p_version, p_request_id,
      p_location, p_url, p_description, p_notes, p_salary_min, p_salary_max, p_follow_up, p_interview,
      p_recruiter_id, p_change_recruiter, p_resume_id);
  elsif p_change_recruiter then
    app_id := public.save_application_with_recruiter(
      p_company, p_role, p_status, p_work_mode, p_date, p_id, p_version, p_request_id,
      p_location, p_url, p_description, p_notes, p_salary_min, p_salary_max, p_follow_up, p_interview, p_recruiter_id);
  else
    app_id := public.save_application(
      p_company, p_role, p_status, p_work_mode, p_date, p_id, p_version, p_request_id,
      p_location, p_url, p_description, p_notes, p_salary_min, p_salary_max, p_follow_up, p_interview);
  end if;
  update public.applications set source = p_source
    where user_id = owner_id and id = app_id and source is distinct from p_source;
  return app_id;
end;
$$;
revoke all on function public.save_application_with_source from public, anon, authenticated;
grant execute on function public.save_application_with_source to authenticated;
commit;
