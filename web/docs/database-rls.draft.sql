-- HISTORICAL REFERENCE ONLY. Do not run with the canonical migration.
-- See supabase/migrations/20261224114525_jobtrack_initial.sql and docs/database-migrations.md.
-- JobTrack 2.0 / Phase 2.3 / REVIEW DRAFT ONLY
-- Apply after database-schema.draft.sql in a fresh, disposable database.
-- Requires Supabase auth.uid() and the authenticated and anon roles.
begin;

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
