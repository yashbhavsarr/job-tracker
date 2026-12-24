-- JobTrack 2.0 initial schema and ownership policies. PostgreSQL 15+.
-- Requires the existing Supabase auth.users, auth.uid() and API roles.
-- The entire schema, privilege boundary and policy set commit together.
begin;

create schema jobtrack_private;
revoke all on schema jobtrack_private from public, anon, authenticated;

create type public.application_status as enum (
  'saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn'
);

create table public.profiles (
  id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text check (length(btrim(display_name)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() unique references auth.users(id) on delete cascade,
  weekly_goal integer not null default 10 check (weekly_goal between 1 and 999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  location text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

create unique index companies_owner_name_key
  on public.companies (user_id, lower(btrim(name)));

create table public.recruiters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 120),
  email text check (btrim(email) <> ''),
  phone text check (btrim(phone) <> ''),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, company_id, id),
  foreign key (user_id, company_id) references public.companies(user_id, id) on delete cascade
);

create table public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  version integer not null default 1 check (version > 0),
  storage_path text not null unique
    check (storage_path ~ ('^' || user_id::text || '/[a-zA-Z0-9][a-zA-Z0-9._-]{0,254}$')),
  uploaded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, name, version)
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company_id uuid not null,
  recruiter_id uuid,
  resume_id uuid,
  role text not null check (length(btrim(role)) between 1 and 120),
  location text check (length(location) <= 120),
  work_mode text not null default 'remote' check (work_mode in ('remote', 'hybrid', 'on_site')),
  status public.application_status not null default 'saved',
  saved_on date,
  applied_on date,
  posting_url text check (length(posting_url) <= 2048 and posting_url ~* '^https?://[^[:space:]]+$'),
  description text check (length(description) <= 4000),
  notes text check (length(notes) <= 4000),
  salary_min_usd numeric(14,2) check (salary_min_usd >= 0 and salary_min_usd <> 'NaN'::numeric),
  salary_max_usd numeric(14,2) check (salary_max_usd >= 0 and salary_max_usd <> 'NaN'::numeric),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  check (status = 'saved' or applied_on is not null),
  check (saved_on is not null or applied_on is not null),
  check (salary_min_usd <= salary_max_usd),
  foreign key (user_id, company_id) references public.companies(user_id, id)
    on delete no action deferrable initially deferred,
  foreign key (user_id, company_id, recruiter_id) references public.recruiters(user_id, company_id, id)
    on delete set null (recruiter_id),
  foreign key (user_id, resume_id) references public.resumes(user_id, id)
    on delete set null (resume_id)
);

create table public.application_status_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  application_id uuid not null,
  event_no bigint not null check (event_no > 0),
  previous_status public.application_status,
  new_status public.application_status not null,
  changed_at timestamptz not null default clock_timestamp(),
  check (previous_status is distinct from new_status),
  foreign key (user_id, application_id) references public.applications(user_id, id) on delete cascade
);

create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  application_id uuid not null,
  round_name text not null check (btrim(round_name) <> ''),
  scheduled_on date,
  scheduled_at timestamptz,
  outcome text not null default 'scheduled'
    check (outcome in ('scheduled', 'completed', 'passed', 'failed', 'cancelled')),
  meeting_url text check (meeting_url ~* '^https?://[^[:space:]]+$'),
  location text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(scheduled_on, scheduled_at) = 1),
  foreign key (user_id, application_id) references public.applications(user_id, id) on delete cascade
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  application_id uuid not null,
  title text not null check (btrim(title) <> ''),
  due_on date not null,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, application_id) references public.applications(user_id, id) on delete cascade
);

-- Access stays closed until reviewed grants and ownership policies are added.
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.companies enable row level security;
alter table public.recruiters enable row level security;
alter table public.resumes enable row level security;
alter table public.applications enable row level security;
alter table public.application_status_history enable row level security;
alter table public.interviews enable row level security;
alter table public.tasks enable row level security;

revoke all on table public.profiles, public.user_settings, public.companies,
  public.recruiters, public.resumes, public.applications, public.application_status_history,
  public.interviews, public.tasks from public, anon, authenticated;
revoke all on type public.application_status from public, anon, authenticated;

create index applications_owner_status_idx on public.applications (user_id, status);
create index applications_owner_date_idx on public.applications (user_id, applied_on desc nulls last, id);
create index applications_owner_company_idx on public.applications (user_id, company_id);
create unique index history_application_order_idx on public.application_status_history (user_id, application_id, event_no);
create index interviews_application_idx on public.interviews (user_id, application_id);
create index interviews_upcoming_day_idx on public.interviews (user_id, scheduled_on)
  where outcome = 'scheduled' and scheduled_on is not null;
create index interviews_upcoming_time_idx on public.interviews (user_id, scheduled_at)
  where outcome = 'scheduled' and scheduled_at is not null;
create index tasks_application_idx on public.tasks (user_id, application_id);
create index tasks_pending_idx on public.tasks (user_id, due_on) where completed_at is null;

-- One timestamp rule for mutable tables. History is append-only for clients.
create function jobtrack_private.touch_updated_at()
returns trigger language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

revoke all on function jobtrack_private.touch_updated_at() from public, anon, authenticated;

create trigger profiles_touch before update on public.profiles
  for each row execute function jobtrack_private.touch_updated_at();
create trigger settings_touch before update on public.user_settings
  for each row execute function jobtrack_private.touch_updated_at();
create trigger companies_touch before update on public.companies
  for each row execute function jobtrack_private.touch_updated_at();
create trigger recruiters_touch before update on public.recruiters
  for each row execute function jobtrack_private.touch_updated_at();
create trigger resumes_touch before update on public.resumes
  for each row execute function jobtrack_private.touch_updated_at();
create trigger applications_touch before update on public.applications
  for each row execute function jobtrack_private.touch_updated_at();
create trigger interviews_touch before update on public.interviews
  for each row execute function jobtrack_private.touch_updated_at();
create trigger tasks_touch before update on public.tasks
  for each row execute function jobtrack_private.touch_updated_at();

-- Use only the affected row, never caller-supplied history or a guessed prior stage.
create function jobtrack_private.record_application_status()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  next_event bigint;
begin
  if tg_relid <> 'public.applications'::pg_catalog.regclass or tg_level <> 'ROW'
     or tg_when <> 'AFTER' or tg_op not in ('INSERT', 'UPDATE') then
    raise exception 'Invalid history trigger context';
  end if;

  if tg_op = 'UPDATE' then
    if old.id <> new.id or old.user_id <> new.user_id then
      raise exception 'Application identity cannot change' using errcode = '23514';
    end if;
    if old.applied_on is not null and new.applied_on is null then
      raise exception 'A submitted application must retain its application date' using errcode = '23514';
    end if;
    if old.status = new.status then
      return new;
    end if;
  end if;

  -- Application writes serialize on the parent row. Never expose a global activity counter.
  select coalesce(pg_catalog.max(h.event_no), 0) + 1 into next_event
  from public.application_status_history as h
  where h.user_id = new.user_id and h.application_id = new.id;

  insert into public.application_status_history (user_id, application_id, event_no, previous_status, new_status)
  values (new.user_id, new.id, next_event, case when tg_op = 'INSERT' then null else old.status end, new.status);
  return new;
end;
$$;

revoke all on function jobtrack_private.record_application_status() from public, anon, authenticated;

create trigger applications_record_status after insert or update on public.applications
  for each row execute function jobtrack_private.record_application_status();

grant usage on type public.application_status to authenticated;

-- profiles
grant select on public.profiles to authenticated;
grant insert (id, display_name) on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- user_settings
grant select on public.user_settings to authenticated;
grant insert (user_id, weekly_goal) on public.user_settings to authenticated;
grant update (weekly_goal) on public.user_settings to authenticated;
create policy user_settings_select_own on public.user_settings
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy user_settings_insert_own on public.user_settings
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy user_settings_update_own on public.user_settings
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- companies
grant select, delete on public.companies to authenticated;
grant insert (user_id, name, location) on public.companies to authenticated;
grant update (name, location) on public.companies to authenticated;
create policy companies_select_own on public.companies
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy companies_insert_own on public.companies
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy companies_update_own on public.companies
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy companies_delete_own on public.companies
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- recruiters
grant select, delete on public.recruiters to authenticated;
grant insert (user_id, company_id, name, email, phone, notes) on public.recruiters to authenticated;
grant update (name, email, phone, notes) on public.recruiters to authenticated;
create policy recruiters_select_own on public.recruiters
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy recruiters_insert_own on public.recruiters
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy recruiters_update_own on public.recruiters
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy recruiters_delete_own on public.recruiters
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- resumes
grant select, delete on public.resumes to authenticated;
grant insert (user_id, name, version, storage_path) on public.resumes to authenticated;
grant update (name) on public.resumes to authenticated;
create policy resumes_select_own on public.resumes
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy resumes_insert_own on public.resumes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy resumes_update_own on public.resumes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy resumes_delete_own on public.resumes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- applications
grant select, delete on public.applications to authenticated;
grant insert (user_id, company_id, recruiter_id, resume_id, role, location, work_mode, status,
  saved_on, applied_on, posting_url, description, notes, salary_min_usd, salary_max_usd) on public.applications to authenticated;
grant update (company_id, recruiter_id, resume_id, role, location, work_mode, status,
  saved_on, applied_on, posting_url, description, notes, salary_min_usd, salary_max_usd) on public.applications to authenticated;
create policy applications_select_own on public.applications
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy applications_insert_own on public.applications
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy applications_update_own on public.applications
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy applications_delete_own on public.applications
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- interviews
grant select, delete on public.interviews to authenticated;
grant insert (user_id, application_id, round_name, scheduled_on, scheduled_at, outcome, meeting_url, location, notes) on public.interviews to authenticated;
grant update (round_name, scheduled_on, scheduled_at, outcome, meeting_url, location, notes) on public.interviews to authenticated;
create policy interviews_select_own on public.interviews
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy interviews_insert_own on public.interviews
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy interviews_update_own on public.interviews
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy interviews_delete_own on public.interviews
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- tasks
grant select, delete on public.tasks to authenticated;
grant insert (user_id, application_id, title, due_on, priority, completed_at) on public.tasks to authenticated;
grant update (title, due_on, priority, completed_at) on public.tasks to authenticated;
create policy tasks_select_own on public.tasks
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy tasks_insert_own on public.tasks
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy tasks_update_own on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy tasks_delete_own on public.tasks
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- application_status_history
grant select on public.application_status_history to authenticated;
create policy application_status_history_select_own on public.application_status_history
  for select to authenticated
  using ((select auth.uid()) = user_id);

commit;
