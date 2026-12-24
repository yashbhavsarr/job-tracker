-- Disposable local PostgreSQL only. Run before the initial migration in an empty database.
-- No real accounts, tokens or credentials. The test runner controls the claim.
begin;

create role anon nologin nosuperuser nobypassrls;
create role authenticated nologin nosuperuser nobypassrls;
create schema auth;
create table auth.users (id uuid primary key);

create function auth.uid() returns uuid
language sql stable security invoker set search_path = pg_catalog
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;

-- Simulate broad defaults so the draft must remove them before granting access.
alter default privileges in schema public grant all on tables to public, anon, authenticated;
alter default privileges in schema public grant all on types to public, anon, authenticated;
alter default privileges grant execute on functions to anon, authenticated;

commit;
