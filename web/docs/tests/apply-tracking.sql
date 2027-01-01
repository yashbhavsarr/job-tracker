-- Disposable database only, after all migrations. Exercises the same owner
-- and version-scoped status update as confirmApplicationSubmission.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare
  owner_id uuid := '00000000-0000-4000-8000-000000000001';
  other_id uuid := '00000000-0000-4000-8000-000000000002';
  request_id uuid := gen_random_uuid();
  app_id uuid;
  stamp timestamptz;
  original_stamp timestamptz;
  submission_date date := current_date - 1;
  posting constant text := 'https://job-boards.greenhouse.io/acme/jobs/12345';
begin
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  app_id := public.save_application_with_source('Acme','Engineer','saved','remote',current_date,
    p_request_id => request_id, p_url => posting, p_notes => 'Keep me', p_description => 'Job description', p_source => 'Company website');
  if public.save_application_with_source('Acme','Engineer','saved','remote',current_date,
    p_request_id => request_id, p_url => posting) <> app_id then raise exception 'Retry created a duplicate'; end if;
  select updated_at into original_stamp from public.applications where id = app_id;
  if not exists (select 1 from public.applications where id = app_id and status = 'saved' and applied_on is null
    and posting_identity = 'greenhouse:acme:12345') then raise exception 'New tracked application is not Saved'; end if;

  perform set_config('request.jwt.claim.sub', other_id::text, true);
  update public.applications set status = 'applied', applied_on = submission_date
    where id = app_id and user_id = owner_id and status = 'saved' and updated_at = original_stamp;
  if found then raise exception 'Cross-account submission'; end if;

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  perform pg_sleep(0.01);
  update public.applications set notes = 'Keep my concurrent edit' where id = app_id and user_id = owner_id;
  update public.applications set status = 'applied', applied_on = submission_date
    where id = app_id and user_id = owner_id and status = 'saved' and updated_at = original_stamp;
  if found then raise exception 'Stale version accepted'; end if;
  select updated_at into stamp from public.applications where id = app_id;
  update public.applications set status = 'applied', applied_on = submission_date
    where id = app_id and user_id = owner_id and status = 'saved' and updated_at = stamp;
  if not found then raise exception 'Owner confirmation failed'; end if;
  if not exists (select 1 from public.applications where id = app_id and status = 'applied'
    and applied_on = submission_date and saved_on = current_date and source = 'Company website'
    and notes = 'Keep my concurrent edit' and description = 'Job description' and posting_url = posting
    and posting_identity = 'greenhouse:acme:12345') then raise exception 'Confirmation lost existing data'; end if;
  update public.applications set status = 'applied', applied_on = current_date
    where id = app_id and user_id = owner_id and status = 'saved' and updated_at = stamp;
  if found then raise exception 'Repeat confirmation overwrote date'; end if;
  if (select count(*) from public.application_status_history where application_id = app_id) <> 2
    or not exists (select 1 from public.application_status_history where application_id = app_id and previous_status = 'saved' and new_status = 'applied')
    then raise exception 'Missing or duplicate status history'; end if;
end
$$;
rollback;
