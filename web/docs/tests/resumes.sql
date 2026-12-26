-- Disposable PostgreSQL only. Run after initial migration and mock Auth bootstrap.
begin;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text, owner_id text, metadata jsonb);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select, insert, delete on storage.objects to authenticated;
commit;
\ir ../../supabase/migrations/20261226150000_resume_library.sql
begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare
  owner text := '00000000-0000-4000-8000-000000000001';
  path text := owner || '/6aa8ab03-5d7b-4677-8ef1-186888c3bb13.pdf';
  cv uuid;
  employer uuid;
begin
  perform set_config('request.jwt.claim.sub', owner, true);
  insert into storage.objects values ('resumes', path, owner, '{"size":123,"mimetype":"application/pdf"}');
  insert into public.resumes(name, storage_path, size_bytes) values ('CV', path, 123) returning id into cv;
  insert into public.companies(name) values ('Acme') returning id into employer;
  insert into public.applications(company_id, role, saved_on, resume_id) values (employer, 'Role', current_date, cv);
  delete from storage.objects where name = path;
  if found then raise exception 'Active object deleted'; end if;
  begin
    update public.resumes set deleting = true where id = cv;
    raise exception 'Linked deletion accepted';
  exception when foreign_key_violation then null;
  end;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  if exists (select from storage.objects) or exists (select from public.resumes) then raise exception 'Cross-owner read'; end if;
  begin
    insert into storage.objects values ('resumes', path, owner, '{}');
    raise exception 'Cross-owner upload';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', owner, true);
  update public.applications set resume_id = null;
  update public.resumes set deleting = true where id = cv;
  begin
    update public.applications set resume_id = cv;
    raise exception 'Deletion race';
  exception when foreign_key_violation then null;
  end;
  delete from storage.objects where name = path;
  if not found then raise exception 'Storage cleanup failed'; end if;
  delete from public.resumes where id = cv;
  if not found then raise exception 'Metadata cleanup failed'; end if;
end;
$$;
rollback;
