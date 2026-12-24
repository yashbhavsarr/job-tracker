# JobTrack 2.0 · Phase 2.5.3 hosted verification

## Verified on the hosted project

The CLI link and the origin in `web/.env.local` both matched **jobtrack-v2**
(`txdcgvimjhlncgesrrxv`). Supabase CLI 3.8.0 reported PostgreSQL 17.12 and a
read-only transaction. Local and hosted migration histories each contained only
`20261224114525`. The [initial migration](../supabase/migrations/20261224114525_jobtrack_initial.sql)
was already applied. This verification made no schema changes.

| Check | Hosted result |
| --- | --- |
| Tables and RLS | All nine expected public tables exist with RLS enabled. |
| Policies | All 31 names, commands, roles, ownership predicates and write checks match the migration. |
| Constraints | 57 validated constraints across the nine tables, including 9 primary keys, 7 unique constraints, 13 foreign keys and 28 checks. Required-column counts matched. |
| Indexes and triggers | 26 valid indexes and nine enabled application triggers. The private trigger functions have the expected security modes and fixed search paths. |
| Effective privileges | No table or column access for `anon`. Authenticated table operations and insert/update column lists match the migration. Neither API role can bypass RLS, use the private schema or execute its functions. |
| Anonymous API | All 36 requests returned HTTP 401 and PostgreSQL `42501`. |
| Public types | Hosted CLI generation matched the local public schema and enum constants. The updated file uses the hosted formatting and includes PostgREST 17.2 metadata. |

The [catalog query](tests/hosted-verification.sql) returns metadata only. To repeat it,
first confirm the linked project and configured origin match V2. Run from `web/`.

```powershell
npx supabase migration list --remote
npx supabase db query --remote --read-only --file docs/tests/hosted-verification.sql
```

Anonymous checks used the publishable key without a user session. Each table received a
limited read, an insert with an invalid NULL primary key, and update and delete requests
filtered to `id IS NULL`. These probes cannot change rows. The permission failures and
effective grants agree. No private record contents were collected.

The hosted generator used `npx supabase gen types typescript --remote --schema public`.
Output was captured separately, checked for valid TypeScript and compared in both
directions against the local public schema. Only after that comparison was
[database.ts](../src/types/database.ts) replaced. Both clients use the same `Database`
generic. See the [migration workflow](database-migrations.md) for regeneration guidance.

## Real authenticated isolation · passed

The project owner reported a successful hosted run with two dedicated test users.
Run marker `JT25-8d36d721-9497-44cb-b260-4aa31fcd4ecd`.

| Check | Reported result |
| --- | --- |
| Sign-in | Both users signed in successfully. |
| Own records | Creation, reading and updating passed. |
| Isolation | Cross-user isolation and forged ownership prevention passed. |
| Relationships | Foreign-key checks passed. |
| Application status | History checks passed. |
| Deletion and cleanup | Both passed. Neither test account had visible application records afterward. |

The report confirms record cleanup. Deletion of the Auth accounts was not reported.
The instructions below are for future runs.

### Create two dedicated users

1. Open [Authentication → Users for jobtrack-v2](https://supabase.com/dashboard/project/txdcgvimjhlncgesrrxv/auth/users).
   Verify the project reference and choose **Add user → Create new user**.
2. Create two new, disposable accounts with distinct email addresses you control and
   separate strong passwords. Use the per-user confirmation option if offered, or confirm
   the two addresses through the normal email flow. Keep global email confirmation unchanged.
3. Check that both accounts are confirmed. Keep their UUIDs privately for cleanup. Use
   fresh accounts with no existing application data. Do not use a personal account.
4. Keep credentials in a password manager. Do not paste passwords or tokens into chat,
   command arguments, shell history, source files or `.env.local`.

### Run only after approving the temporary data

In an interactive VS Code terminal, change to `web/` and run:

```powershell
node docs/tests/hosted-isolation.mjs
```

The [runner](tests/hosted-isolation.mjs) verifies the V2 link and origin, prompts for each
email and hides password input. It uses separate in-memory Supabase sessions without
persistence or token refresh. It prints a unique `JT25-...` marker. Keep that marker
for recovery. The runner checks that the accounts are distinct and that all nine tables
are empty for each. It never uses a privileged key.

- Type **CREATE** only to approve creating temporary records. The runner creates one
  company and application per user. It checks own reads and updates, cross-user reads
  and edits, forged ownership, a foreign-company assignment, rollback of a rejected
  status change, and the initial and changed history events. An unchanged status must
  add no event. Direct history inserts and updates must fail.
- Type **DELETE** only to approve the deletion checks and cleanup. The runner tests
  cross-user deletion and direct history deletion, then deletes the two owned applications
  and verifies the history cascades. It removes the matching companies and checks that
  both accounts are empty. Any other answer leaves the records for later cleanup.

The runner stops on unexpected results. Record only the pass/fail summary and error code.
Avoid sharing emails, IDs, passwords or tokens. A successful run should end with
`Cleanup passed`. The script does not delete Auth users.

### Recover or clean up an interrupted run

Use the exact marker and the same accounts in the same A/B order. Replace the example
placeholder with the printed marker, including the `JT25-` prefix.

```powershell
node docs/tests/hosted-isolation.mjs --cleanup JT25-<run-uuid>
```

The cleanup mode requires **DELETE** and scopes deletion to the two owners, exact marker,
matching company and application IDs, test role and notes. It stops if there are unrelated
applications, recruiters, tasks or interviews. If it stops, inspect the marked records
individually. Do not use a broad delete or a project reset.

After successful cleanup, verify the two temporary identities in the V2 dashboard using
the UUIDs recorded at creation. Separately approve and delete **only those two Auth users**
from Authentication → Users. Account removal can cascade to owned data, so stop if either
account contains unrelated records.

## Scope and limitations

The catalog, migration history, type generation and anonymous checks were verified directly
on the hosted project. The authenticated results above come from the project owner's report.
Earlier [local SQL tests](database-security.md#local-verification) used simulated identities.
Concurrency checks ran only in disposable PostgreSQL. Storage permissions and application
authentication remain outside this verification.

References — [Supabase user management](https://supabase.com/docs/guides/auth/managing-user-data),
[Password authentication](https://supabase.com/docs/guides/auth/passwords),
[Type generation](https://supabase.com/docs/guides/api/rest/generating-types).
