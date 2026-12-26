begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array['application/pdf']);

alter table public.resumes
  add column size_bytes integer check (size_bytes between 1 and 5242880),
  add column deleting boolean not null default false;

-- Preserve existing links, including during concurrent deletes.
alter table public.applications drop constraint applications_user_id_resume_id_fkey,
  add constraint applications_user_id_resume_id_fkey foreign key (user_id, resume_id)
  references public.resumes (user_id, id) on delete no action deferrable initially deferred;
create index applications_owner_resume_idx on public.applications (user_id, resume_id) where resume_id is not null;

grant insert (size_bytes) on public.resumes to authenticated;
grant update (deleting) on public.resumes to authenticated;
alter policy resumes_insert_own on public.resumes with check (
  user_id = (select auth.uid()) and size_bytes is not null and
  storage_path ~ ('^' || user_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]pdf$')
  and exists (select from storage.objects o where o.bucket_id = 'resumes' and o.name = storage_path
    and o.metadata->>'mimetype' = 'application/pdf' and o.metadata->>'size' = size_bytes::text)
);
alter policy resumes_delete_own on public.resumes using (user_id = (select auth.uid()) and deleting
  and not exists (select from storage.objects o where o.bucket_id = 'resumes' and o.name = storage_path));

create policy resume_objects_read on storage.objects for select to authenticated using (
  bucket_id = 'resumes' and owner_id = (select auth.uid())::text
  and split_part(name, '/', 1) = (select auth.uid())::text
);
create policy resume_objects_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'resumes' and owner_id = (select auth.uid())::text and
  name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]pdf$')
);
create policy resume_objects_remove on storage.objects for delete to authenticated using (
  bucket_id = 'resumes' and owner_id = (select auth.uid())::text
  and split_part(name, '/', 1) = (select auth.uid())::text
  and not exists (select from public.resumes r where r.user_id = (select auth.uid())
    and r.storage_path = storage.objects.name and not r.deleting)
);

-- Keep a retryable deletion marker until Storage confirms removal.
create function jobtrack_private.guard_resume() returns trigger
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
begin
  if tg_table_name = 'resumes' then
    if old.deleting and not new.deleting then
      raise exception 'Deletion already started' using errcode = '23514';
    end if;
    if new.deleting and exists (select from public.applications
      where user_id = new.user_id and resume_id = new.id) then
      raise exception 'Resume in use' using errcode = '23503';
    end if;
  elsif new.resume_id is not null then
    perform 1 from public.resumes where user_id = new.user_id and id = new.resume_id
      and not deleting for share;
    if not found then raise exception 'Resume unavailable' using errcode = '23503'; end if;
  end if;
  return new;
end;
$$;
revoke all on function jobtrack_private.guard_resume() from public, anon, authenticated;
create trigger prevent_linked_resume_removal before update of deleting on public.resumes
  for each row execute function jobtrack_private.guard_resume();
create trigger prevent_deleting_resume_links before insert or update of resume_id on public.applications
  for each row execute function jobtrack_private.guard_resume();
commit;
