# JobTrack database workflow

## Canonical source

For v2.0.0, verify the target history before deployment. The earlier phase instructions describe individual upgrades. For a project through Phase 9, review the dry run for the [INR migration](../supabase/migrations/20261228090000_inr_expectations.sql) and verify the new save_application_inr RPC after the approved migration.

The ordered files in [supabase/migrations](../supabase/migrations/) define the database.
The initial migration is [20261224114525_jobtrack_initial.sql](../supabase/migrations/20261224114525_jobtrack_initial.sql).
It requires existing Supabase Auth infrastructure and API roles. It creates the private
schema, enum, nine tables, constraints, indexes, triggers and grants, then applies all
31 ownership policies. One transaction covers the entire change. The migration never
creates test accounts, Auth objects or roles.

The [schema](database-schema.md) and [security guide](database-security.md) explain the
design. The two SQL drafts in `docs/` are historical references. Never run them alongside
the migration. A database with prior draft objects requires a separate reconciliation plan.

## Phase 4.7 deployment prerequisite

[20261225123000_save_application.sql](../supabase/migrations/20261225123000_save_application.sql)
adds a per-user create retry key and an authenticated
security-invoker function. The existing RLS policies and status trigger remain in force.
Deploy the migration before releasing the new application editor. The editor requires
the RPC for creates and edits.

1. From `web/`, verify the linked V2 project reference is `txdcgvimjhlncgesrrxv`.
   Run `npx supabase migration list` and `npx supabase db push --dry-run`.
2. Check the dry run against the pending migrations below. After approval, apply the
   reviewed migrations with `npx supabase db push` and verify the migration list again.
3. Compare `npx supabase gen types typescript --linked --schema public` with
   `src/types/database.ts`. Verify the RPC, the nullable retry key, and the authenticated
   save flow before releasing the editor. Use the disposable database for SQL fixtures.

## Phase 5 interview bookings

[20261225143000_interview_uniqueness.sql](../supabase/migrations/20261225143000_interview_uniqueness.sql)
requires the Phase 4.7 migration first. It blocks duplicate non-cancelled bookings for
the same application, normalized round, and date or instant. The legacy application
round and its editable name share a key. No new API fields are required.

Before applying it, review existing bookings for duplicates using the index expression.
If duplicates exist, the migration fails without removing records. Resolve them with
the affected owners before retrying. On a disposable cluster, run the migration followed
by `docs/tests/interviews.sql`. Verify scheduling, rescheduling and cancellation in the
authenticated workspace, including a Phase 4 interview.

## Phase 7 private résumé library

After Phases 1–6, review [20261226150000_resume_library.sql](../supabase/migrations/20261226150000_resume_library.sql).
From `web/`, verify the linked V2 project and run `npx supabase migration list` and
`npx supabase db push --dry-run`. Confirm only this migration is pending and the
`resumes` bucket is unused. Apply with `npx supabase db push` after approval.
Compare `npx supabase gen types typescript --linked --schema public` with
`src/types/database.ts` before releasing the library.

Check that the private bucket accepts only application/pdf up to 5,242,880 bytes.
Review existing Storage policies for broad grants. Verify owner isolation, signed
links, invalid PDF cleanup and linked-file deletion protection with two test accounts.
Existing metadata with legacy paths needs a separate review before use. The migration
preserves those rows and changes the application FK to prevent automatic unlinking.

Uploads go directly to Storage to avoid the Vercel request limit. The server checks
PDF structure and size before recording a version. Interrupted transfers can leave
unregistered objects. Review owner-scoped orphan objects through the Storage API
before removing them. Run `docs/tests/resumes.sql` only on a disposable test database.

## Phase 7.3–7.4 résumé integration

After the private bucket migration, verify the linked V2 project and run
`npx supabase migration list` and `npx supabase db push --dry-run` from `web/`.
Confirm only [20261226170000_resume_integration.sql](../supabase/migrations/20261226170000_resume_integration.sql)
is pending. Apply with `npx supabase db push` before releasing the updated UI.
Check the generated public types for `is_default`, `set_default_resume` and
`save_application_with_resume`. Existing versions start without a default.
Verify switching defaults, linking and unlinking, and current-link metrics using
two accounts. Run `docs/tests/resume-integration.sql` only on a disposable cluster
after the previous migrations and the mock Storage setup in `docs/tests/resumes.sql`.

Automatic orphan cleanup is deferred. Storage listing and deletion cannot atomically
exclude a concurrent registration. The current upload flow has no durable lease
to distinguish an interrupted upload from an active one, even after 24 hours.

## Phase 8.1–8.2 tasks

Review [20261226190000_task_management.sql](../supabase/migrations/20261226190000_task_management.sql)
after Phase 7. Check for duplicate pending managed follow-ups before applying.
The partial unique index rejects duplicates without deleting existing records.
The existing database priority `normal` represents Medium. Date-only deadlines
use `due_on` and timed deadlines additionally store a UTC instant in `due_at`.

From `web/`, verify the linked V2 project, run `npx supabase migration list` and
`npx supabase db push --dry-run`, and confirm only the task migration is pending.
After approval, apply with `npx supabase db push` and compare the generated public
types with `src/types/database.ts`. Run `docs/tests/tasks.sql` on a disposable
database and `npm run test:e2e:phase8` against the isolated local stack.

## Phase 8.3–8.4 reminders

Apply [20261226210000_reminders.sql](../supabase/migrations/20261226210000_reminders.sql)
after task management and before deploying the notification centre. Verify the
linked V2 project with `npx supabase migration list` and review
`npx supabase db push --dry-run`. Apply with `npx supabase db push` after review.
Compare generated public types with `src/types/database.ts`. Run
`docs/tests/reminders.sql` only on a disposable database and
`npm run test:e2e:phase8` on the isolated local stack.

Reminders are evaluated on request in the browser's reported time zone.
Only interaction state and preferences persist. Follow-up and stale alerts
share one occurrence per status event. Date-only interviews use today and
tomorrow. Older completed interviews have no recorded completion timestamp
and cannot start a post-interview countdown. Snoozes expire at local midnight
on the selected day. Changes appear on refresh or dashboard mutations.

## Phase 9 productivity

Review [20261227090000_productivity.sql](../supabase/migrations/20261227090000_productivity.sql)
after Phase 8. Existing applications retain a null source (Unknown). Templates
are private and the new save RPC delegates to the existing transaction functions.
From web/, verify the V2 target with `npx supabase migration list` and
`npx supabase db push --dry-run`. Apply the reviewed migration before deploying
the frontend, then compare generated types with src/types/database.ts.
Run docs/tests/productivity.sql on a disposable database and
`npm run test:e2e:phase9` on the isolated local stack.

## Phase 12.2 duplicate posting protection

Apply [20270101090000_posting_identity.sql](../supabase/migrations/20270101090000_posting_identity.sql)
**before merging/deploying the dependent frontend**. From `web/`, verify the
linked project and remote migration list, then inspect `npx supabase db push --remote --dry-run`.
Only this migration should be pending. Apply with `npx supabase db push --remote`
after review and verify the generated public types contain the nullable
`applications.posting_identity` field.

The private trigger derives IDs for supported LinkedIn, Indeed, Greenhouse and
Lever URL formats. A partial unique index prevents concurrent duplicate writes
within one account. Other URLs and same-company/role matches are review-only.
Old rows are not backfilled, merged or removed. An unchanged historical URL
keeps its null identity; editing the URL may register a known posting ID.
The UI can warn about historical duplicates using their existing URLs.
No client may directly set the derived field. The existing transactional save
RPCs, request retry keys and policies remain unchanged.

Run `docs/tests/posting-identity.sql` on a disposable PostgreSQL database after
migrations and the private workspace duplicate regression with the local E2E stack.
Never run fixtures against production.

## Local setup

Run commands from `web/` with Node.js 22. Use `npm ci` and check `npx supabase --version`.
The project pins CLI 3.8.0. On Windows x64 the CLI uses the optional
`@supabase/cli-windows-x64` binary. If npm omitted it, run
`npm install --no-save @supabase/cli-windows-x64@3.8.0` and check the version again.
The local configuration is [supabase/config.jsonc](../supabase/config.jsonc).
It uses project ID `jobtrack-v2`, PostgreSQL 17, migrations enabled, seeding disabled,
and automatic API exposure of new tables disabled. The ID identifies a local project.
The CLI is now linked to jobtrack-v2. Check the link before any hosted command.

For a full local stack, install a Docker-compatible runtime and start it before running
`npx supabase start` in a fresh local project. Inspect local migration status with
`npx supabase migration list`. Use `npx supabase stop` when finished. Keep local CLI state,
keys and environment files out of version control. A fresh local stack supplies the Auth
schema and roles, so skip the test bootstrap there.

## Automated disposable SQL regression

`bash scripts/test-sql.sh` (Linux/Bash with Docker) starts a new private
PostgreSQL 17 container without published ports, applies all 11 migrations
and runs 13 regression scripts at the relevant schema versions, including
the mock Storage policy checks and apply-tracking. It never reads a database
URL or contacts the hosted project. The container is removed when finished.
GitHub Actions runs this on PRs and main pushes.

## Testing without Docker

Use a **new disposable PostgreSQL 15+ cluster** bound to loopback. The test bootstrap
creates cluster-wide roles. Do not run it in a shared cluster or a hosted database.
Configure `psql` to connect to the disposable database using local connection settings.
Verify the target before executing these commands.

```sh
psql -X -v ON_ERROR_STOP=1 -f docs/tests/rls-bootstrap.sql -f supabase/migrations/20261224114525_jobtrack_initial.sql -f docs/tests/rls-authorization.sql -f docs/tests/migration-integrity.sql
```

For Phase 4.7, run the following on the same disposable cluster after the initial
tests. The integrity test above checks the initial index count.

```sh
psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/20261225123000_save_application.sql -f docs/tests/save-application.sql
```

For the full regression suite, create the migration history table in the disposable cluster and record each applied version. Run the remaining migrations in order, using docs/tests/resumes.sql in place of the resume library migration because that fixture applies it. Run interviews.sql, recruiters.sql, resume-integration.sql, tasks.sql, reminders.sql, productivity.sql, salary.sql and posting-identity.sql from docs/tests after all migrations, followed by hosted-verification.sql against the disposable cluster.

The bootstrap simulates Auth and broad default grants. The migration is the production
SQL under test. Authorization tests switch to non-superuser client roles and check
effective access in both directions. The integrity script checks per-table constraints,
RLS, policy counts, indexes, triggers and account deletion. Both suites roll back their
fixtures. The migration remains installed for local type generation. Discard the entire
test cluster afterward.

For a concurrency check, create a disposable application in Applied. In one authenticated
session, update it to Screening and hold the transaction open. In a second session with
the same identity, update the same row to Interview. After the first transaction commits,
the second should finish. Verify events 1–3 in order with the correct previous statuses.
This tests serialization, not a stale-client conflict rule. Future writes should also check
the expected prior status.

## Database types

Generate from a freshly migrated local database. The official CLI defaults to its local
stack. In PowerShell, capture the output and check success before replacing the file.

```powershell
$generated = npx supabase gen types typescript --schema public
if ($LASTEXITCODE -ne 0 -or -not ($generated -match 'export type Database')) {
  throw 'Type generation failed'
}
$body = ($generated -join "`n").Trim() -replace '(?m)[ \t]+$', ''
[IO.File]::WriteAllText((Join-Path (Get-Location) 'src/types/database.ts'), $body + "`n")
```

For standalone PostgreSQL, CLI 3.8.0 calls the explicit database URL option `--remote`
even for a loopback database. For the local test, the command used
`supabase gen types typescript --schema public --remote=<local-loopback-url>`.
Use only a verified local target and supply the password through the local environment,
never in a checked-in URL. The original local types came from PostgreSQL 18.4. The current [database types](../src/types/database.ts)
come from hosted PostgreSQL 17.12. Public types and constants matched the local version.
The hosted generator added PostgREST metadata and changed formatting.

Both Supabase clients use `Database`. The generator describes public rows, inserts,
updates, the status enum and relationships. There are no public RPCs. It does not model
RLS, column grants or every CHECK constraint. In particular, generated history write
shapes do not authorize history writes. Leave system fields out of client payloads.

Keep [demo types](../src/types/application.ts) separate. Future adapters must map title-case
statuses to lowercase enum values, On-site to `on_site`, blank optional strings to NULL,
salary strings to numeric USD fields and company names to owned IDs. Use `saved_on` and
`applied_on` for distinct dates. Map scheduled interviews and follow-ups to child records.
See [the field mapping](database-schema.md#application-fields-and-frontend-mapping).

## Future changes and deployment review

1. Create a new migration with `npx supabase migration new descriptive_name`. Keep
   applied files immutable. Add grants and RLS atomically for new private tables.
2. Test the full ordered set on a fresh local database. Also test the upgrade from the
   previous version. Regenerate types and run lint, TypeScript and build checks.
3. For Phase 2.5, obtain deployment approval, verify the intended project and PostgreSQL
   version, inspect existing objects and migration history, and confirm a recovery plan.
   Match the local PostgreSQL major version to the target before the final rehearsal.
4. Only after approval, authenticate the CLI and link the verified project. Inspect the
   remote migration list and a dry run. Stop if unrelated migrations, schema drift or
   unexpected privileges appear. Review the planned SQL before authorizing application.
5. After the approved deployment, verify migration history, grants, policy behavior with
   separate accounts and generated type parity. Never run local fixtures on the target.

Phase 2.4 was local only. The initial migration was subsequently deployed. Phase 2.5.3
confirmed the matching histories, hosted schema and anonymous denials. See the
[hosted report](hosted-verification.md) for the completed two-account isolation test.

## Verification record

PostgreSQL 18.4 accepted the migration twice on fresh databases. A deliberately conflicting
`tasks` table caused the initial transaction to fail. The preexisting table remained and
the new schema, enum and tables rolled back. The tests confirmed nine tables, 31 policies,
26 indexes, nine application triggers and validated constraints. Two overlapping writes
from independent authenticated connections serialized into Applied → Screening → Interview.
The second connection waited on a lock. The local cluster was removed after testing.

PostgreSQL 15 is the minimum because of column-specific `ON DELETE SET NULL`. Local
configuration targets 17. Standalone tests used 18.4. The hosted server reports 17.12, and the
effective grants for both API roles were verified. Phase 10 exercised authenticated sessions on local Supabase.

References — [Supabase CLI setup](https://supabase.com/docs/guides/local-development/cli/getting-started),
[Type generation](https://supabase.com/docs/guides/api/rest/generating-types),
[Migration workflow](https://supabase.com/docs/guides/deployment/database-migrations),
[PostgreSQL 15 foreign keys](https://www.postgresql.org/docs/15/ddl-constraints.html).

### Phase 22 — Unified discovery identity

Apply [20270101120000_discovery_identity.sql](../supabase/migrations/20270101120000_discovery_identity.sql)
before deploying Phase 22. The migration extends the existing owner-scoped identity
trigger for explicit Jooble, Himalayas and Ashby job URLs. It does not backfill
existing records, add tables, change grants, or change generated database types.
Existing rows retain their identities until a posting URL changes.


### Phase 23 — Indeed India posting identity

Apply [20270102100000_indeed_india_identity.sql](../supabase/migrations/20270102100000_indeed_india_identity.sql)
before deploying Phase 23. The migration recognizes the exact `in.indeed.com/viewjob?jk=…`
URL format alongside existing Indeed hosts. It preserves the existing owner-scoped
unique index, trigger, grants and historical identities; no backfill or type changes.
