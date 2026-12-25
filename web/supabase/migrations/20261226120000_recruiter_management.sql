begin;

alter table public.recruiters
  add column designation text check (length(designation) <= 120),
  add column linkedin_url text check (length(linkedin_url) <= 2048 and linkedin_url ~* '^https://(www\.)?linkedin\.com/in/[a-z0-9_-]+/?$'),
  add column create_request_id uuid;

create unique index recruiters_create_request_key
  on public.recruiters (user_id, create_request_id) where create_request_id is not null;
grant insert (designation, linkedin_url, create_request_id) on public.recruiters to authenticated;
grant update (designation, linkedin_url) on public.recruiters to authenticated;

-- Resolve the company and create the contact together. No existing company is renamed.
create function public.create_recruiter(
  p_company text, p_name text, p_request_id uuid,
  p_email text default null, p_phone text default null, p_notes text default null,
  p_designation text default null, p_linkedin_url text default null
) returns uuid
language plpgsql security invoker set search_path = pg_catalog, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  company uuid;
  contact uuid;
begin
  if owner_id is null or p_request_id is null then
    raise exception 'Missing identity or request' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text || ':recruiter:' || p_request_id::text, 0));
  select id into contact from public.recruiters where user_id = owner_id and create_request_id = p_request_id;
  if found then return contact; end if;

  insert into public.companies (user_id, name) values (owner_id, btrim(p_company))
    on conflict (user_id, lower(btrim(name))) do nothing returning id into company;
  if company is null then
    select id into strict company from public.companies
      where user_id = owner_id and lower(btrim(name)) = lower(btrim(p_company));
  end if;

  insert into public.recruiters (user_id, company_id, name, email, phone, notes, designation, linkedin_url, create_request_id)
    values (owner_id, company, btrim(p_name), lower(btrim(p_email)), p_phone, p_notes, p_designation, p_linkedin_url, p_request_id)
    returning id into contact;
  return contact;
end;
$$;

-- Explicit link changes use the original save transaction. The composite FK enforces
-- both ownership and company membership. A retried create must never relink a row.
create function public.save_application_with_recruiter(
  p_company text, p_role text, p_status public.application_status, p_work_mode text, p_date date,
  p_id uuid default null, p_version timestamptz default null, p_request_id uuid default null,
  p_location text default null, p_url text default null, p_description text default null,
  p_notes text default null, p_salary_min numeric default null, p_salary_max numeric default null,
  p_follow_up date default null, p_interview date default null, p_recruiter_id uuid default null
) returns uuid
language plpgsql security invoker set search_path = pg_catalog, pg_temp
as $$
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
  app_id := public.save_application(
    p_company, p_role, p_status, p_work_mode, p_date, p_id, p_version, p_request_id,
    p_location, p_url, p_description, p_notes, p_salary_min, p_salary_max, p_follow_up, p_interview
  );
  update public.applications set recruiter_id = p_recruiter_id
    where user_id = owner_id and id = app_id and recruiter_id is distinct from p_recruiter_id;
  return app_id;
end;
$$;

revoke all on function public.create_recruiter from public, anon, authenticated;
revoke all on function public.save_application_with_recruiter from public, anon, authenticated;
grant execute on function public.create_recruiter to authenticated;
grant execute on function public.save_application_with_recruiter to authenticated;

commit;
