-- Optional setup for a NEW, EMPTY Supabase project only.
-- Existing application tables and RLS policies should be reviewed, not overwritten.
create table public.applications (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    company text not null check (char_length(trim(company)) between 1 and 120),
    role text not null check (char_length(trim(role)) between 1 and 160),
    status text not null default 'Applied' check (status in ('Applied','Interview','Offer','Rejected')),
    applied_on date not null,
    created_at timestamptz not null default now()
);
create index applications_owner_date on public.applications (user_id, applied_on desc);
alter table public.applications enable row level security;
revoke all on public.applications from anon;
grant select, insert, update, delete on public.applications to authenticated;
create policy "Read own applications" on public.applications for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own applications" on public.applications for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own applications" on public.applications for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own applications" on public.applications for delete to authenticated using ((select auth.uid()) = user_id);
