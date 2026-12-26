-- Disposable PostgreSQL after the private library and application migrations.
begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare
  owner text := '00000000-0000-4000-8000-000000000001';
  other text := '00000000-0000-4000-8000-000000000002';
  first_id uuid;
  second_id uuid;
  contact uuid;
  app uuid;
  request_id uuid := gen_random_uuid();
  stamp timestamptz;
begin
  perform set_config('request.jwt.claim.sub', owner, true);
  for i in 1..2 loop
    insert into storage.objects values ('resumes', owner || '/' || gen_random_uuid() || '.pdf', owner,
      '{"size":123,"mimetype":"application/pdf"}');
  end loop;
  insert into public.resumes (name, storage_path, size_bytes, version)
    select 'CV', name, 123, row_number() over (order by name) from storage.objects;
  select id into first_id from public.resumes where version = 1;
  select id into second_id from public.resumes where version = 2;
  perform public.set_default_resume(first_id, true);
  perform public.set_default_resume(second_id, true);
  perform public.set_default_resume(first_id, false);
  if (select count(*) from public.resumes where is_default) <> 1
    or not exists (select from public.resumes where id = second_id and is_default) then
    raise exception 'Default selection failed';
  end if;
  contact := public.create_recruiter('Acme', 'Contact', gen_random_uuid());
  app := public.save_application_with_resume('Acme', 'Engineer', 'applied', 'remote', current_date,
    p_request_id => request_id, p_resume_id => first_id, p_change_recruiter => true,
    p_recruiter_id => contact, p_follow_up => current_date + 1, p_interview => current_date + 2);
  perform public.save_application_with_resume('Acme', 'Engineer', 'offer', 'remote', current_date,
    p_request_id => request_id, p_resume_id => second_id);
  if not exists (select from public.applications where id = app and recruiter_id = contact and resume_id = first_id)
    or (select count(*) from public.application_status_history) <> 1 then raise exception 'Replay changed links'; end if;
  select updated_at into stamp from public.applications where id = app;
  perform public.save_application_with_resume('Acme', 'Engineer', 'applied', 'remote', current_date,
    p_id => app, p_version => stamp, p_resume_id => second_id,
    p_follow_up => current_date + 1, p_interview => current_date + 2);
  if not exists (select from public.applications where id = app and recruiter_id = contact and resume_id = second_id)
    or (select count(*) from public.tasks) <> 1 or (select count(*) from public.interviews) <> 1 then
    raise exception 'Edit changed unrelated data';
  end if;
  begin
    perform public.save_application_with_resume('Acme', 'Engineer', 'offer', 'remote', current_date,
      p_id => app, p_version => stamp);
    raise exception 'Stale write accepted';
  exception when serialization_failure then null;
  end;
  perform set_config('request.jwt.claim.sub', other, true);
  begin
    perform public.set_default_resume(first_id, true);
    raise exception 'Foreign default accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    perform public.save_application_with_resume('Acme', 'Other', 'applied', 'remote', current_date,
      p_request_id => gen_random_uuid(), p_resume_id => first_id);
    raise exception 'Foreign link accepted';
  exception when foreign_key_violation then null;
  end;
  if exists (select from public.applications) then raise exception 'Partial save'; end if;
  perform set_config('request.jwt.claim.sub', owner, true);
  update public.resumes set deleting = true where id = first_id;
  select updated_at into stamp from public.applications where id = app;
  begin
    perform public.save_application_with_resume('Acme', 'Engineer', 'offer', 'remote', current_date,
      p_id => app, p_version => stamp, p_resume_id => first_id);
    raise exception 'Deleting version accepted';
  exception when foreign_key_violation then null;
  end;
  if (select count(*) from public.interviews) <> 1 or (select count(*) from public.tasks) <> 1
    or (select count(*) from public.application_status_history) <> 1 then raise exception 'Failed save leaked changes'; end if;
  perform public.save_application_with_resume('Acme', 'Engineer', 'applied', 'remote', current_date,
    p_id => app, p_version => stamp, p_follow_up => current_date + 1, p_interview => current_date + 2);
  perform public.set_default_resume(second_id, false);
  if exists (select from public.resumes where is_default) or
    not exists (select from public.applications where id = app and resume_id is null and recruiter_id = contact) then
    raise exception 'Unlink or unset failed';
  end if;
end;
$$;
rollback;
