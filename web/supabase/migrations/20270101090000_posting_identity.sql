begin;

-- Historical rows retain NULL identities, even when edited without changing their URL.
-- Only explicit provider job IDs are unique. Generic URLs remain review-only.
alter table public.applications add column posting_identity text;
create unique index applications_owner_posting_key
  on public.applications (user_id, posting_identity) where posting_identity is not null;

-- No authenticated INSERT/UPDATE privilege on posting_identity is granted.
-- Derive it on every insert or URL change, including writes via existing save RPCs.
create function jobtrack_private.set_posting_identity() returns trigger
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare
  parts text[];
  host text;
  path text;
  query text;
  matched text[];
  candidate text;
  key_count integer;
begin
  if tg_op = 'UPDATE' then
    if old.posting_url is not distinct from new.posting_url then
      new.posting_identity := old.posting_identity;
      return new;
    end if;
  end if;
  new.posting_identity := null;
  if new.posting_url is null or length(new.posting_url) > 2048
     or new.posting_url ~ '[[:space:][:cntrl:]]' then return new; end if;
  parts := regexp_match(new.posting_url, '^https?://([^/?#]+)(/[^?#]*)?([?][^#]*)?(#.*)?$', 'i');
  if parts is null then return new; end if;
  host := lower(parts[1] collate "C");
  path := coalesce(parts[2], '');
  query := coalesce(parts[3], '');

  if host ~ '^(?:(?:www|[a-z]{2})[.])?linkedin[.]com$' then
    matched := regexp_match(path collate "C", '^/jobs/view/(?:[A-Za-z0-9_-]+-)?([0-9]{1,25})/?$');
    if matched is not null then new.posting_identity := 'linkedin:' || matched[1]; end if;
  elsif host ~ '^(?:www[.])?indeed[.](?:com|co[.]in)$' and path ~ '^/viewjob/?$' then
    select count(*), min(m.value[1]) into key_count, candidate
      from regexp_matches(query, '(?:^[?]|&)jk=([^&]*)', 'g') as m(value);
    if key_count = 1 and candidate collate "C" ~* '^[a-f0-9]{16}$' then
      new.posting_identity := 'indeed:' || lower(candidate collate "C");
    end if;
  elsif host in ('boards.greenhouse.io', 'job-boards.greenhouse.io') then
    matched := regexp_match(path collate "C", '^/([A-Za-z0-9_-]{1,100})/jobs/([0-9]{1,25})/?$');
    if matched is not null then new.posting_identity := 'greenhouse:' || matched[1] || ':' || matched[2]; end if;
  elsif host in ('jobs.lever.co', 'jobs.eu.lever.co') then
    matched := regexp_match(path collate "C", '^/([A-Za-z0-9_-]{1,100})/([a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12})/?$');
    if matched is not null then new.posting_identity := 'lever:' || host || ':' || matched[1] || ':' || lower(matched[2] collate "C"); end if;
  end if;
  return new;
end;
$$;
revoke all on function jobtrack_private.set_posting_identity() from public, anon, authenticated;
create trigger applications_posting_identity before insert or update on public.applications
  for each row execute function jobtrack_private.set_posting_identity();

commit;
