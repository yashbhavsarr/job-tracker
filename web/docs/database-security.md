# JobTrack 2.0 · Phase 2.4 authorization

**Canonical source** - [Initial migration](../supabase/migrations/20261224114525_jobtrack_initial.sql).
The [workflow](database-migrations.md) covers local verification and future deployment review.

## Execution order

1. Only in a disposable standalone PostgreSQL cluster, run [rls-bootstrap.sql](tests/rls-bootstrap.sql).
2. Apply the initial migration once. Schema, grants and policies commit together.
3. Run [rls-authorization.sql](tests/rls-authorization.sql) and [migration-integrity.sql](tests/migration-integrity.sql). Both roll back fixtures.

The previous SQL drafts are historical. Never run the bootstrap or fixtures in a hosted project.

## Authorization model

The application uses the public Supabase key. No client currently runs database queries.
Once authentication exists, the Data API must verify the JWT and establish the request identity.
The policies trust the database's `auth.uid()` result. They do not trust a submitted owner UUID.
Direct SQL users can set local session variables, so a database login or arbitrary SQL endpoint
must never be handed to browser clients.

All policies apply only to `authenticated`. Each uses the predicate
`(select auth.uid()) = user_id`, with `id` replacing `user_id` for profiles.
The scalar subquery lets PostgreSQL evaluate the identity once per statement. A NULL identity
cannot satisfy equality. There are no anonymous or unrestricted policies.

| Policy suffix | Clause | Effect |
| --- | --- | --- |
| `_select_own` | `USING` | Only the owner's rows are visible. |
| `_insert_own` | `WITH CHECK` | The resulting row must belong to the caller. |
| `_update_own` | `USING` and `WITH CHECK` | Both the old row and its new values must belong to the caller. |
| `_delete_own` | `USING` | Only owned rows can be deleted, subject to foreign keys. |

Every policy name starts with its table name. The database defaults writable ownership
fields to `auth.uid()`. Explicit values are checked too. No client has update privileges
on ownership, primary keys or system timestamps. A hidden row usually yields zero affected
rows. A forged insert or forbidden column change raises insufficient privilege.

## Permission matrix

Each allowed operation is scoped to the authenticated owner. `anon` and `PUBLIC` receive
no privileges on these tables. A dash means no grant and no corresponding policy.

| Table | SELECT | INSERT | UPDATE | DELETE | Policies |
| --- | --- | --- | --- | --- | ---: |
| `profiles` | Own | Own | Display name | — | 3 |
| `user_settings` | Own | Own | Weekly goal | — | 3 |
| `companies` | Own | Own | Name, location | Own | 4 |
| `recruiters` | Own | Own | Name, contacts, notes | Own | 4 |
| `resumes` | Own | Own | Name | Own | 4 |
| `applications` | Own | Own | Job fields, status, dates and associations | Own | 4 |
| `interviews` | Own | Own | Round, schedule, outcome, location, link and notes | Own | 4 |
| `tasks` | Own | Own | Title, due date, priority and completion | Own | 4 |
| `application_status_history` | Own | — | — | — | 1 |

The schema revokes all table and enum privileges from `PUBLIC`, `anon` and `authenticated`
before the migration grants enum usage and the matrix above. Inserts and updates list
permitted columns explicitly. No table-wide write grant, truncate, references, trigger or
private function execution privilege is given. The tests simulate broad default grants
and inspect effective privileges, including inherited PUBLIC permissions. No global role
or unrelated schema is modified by the migration.

Profile and settings deletion is reserved for account cleanup. A user can restore the
default goal by setting it to 10. One-row constraints and the 1–999 range remain enforced.
No profile is automatically provisioned. Recruiter company, interview and task parent,
résumé version and storage path are set at insertion and cannot be reassigned by clients.

## Relationship integrity and history

RLS alone cannot validate that a foreign UUID belongs to the caller. Composite foreign
keys pair owner and referenced ID. A recruiter assignment must also match the application
company. Deleting a recruiter or résumé clears only the corresponding optional ID.
Deleting an application removes its history, interviews and tasks. The company foreign
key is deferred so account cleanup can cascade in either order. A linked company still
cannot be deleted at commit.

The original résumé reference accepted arbitrary paths. The schema now requires
`<owner UUID>/<filename>`, where the filename starts with an ASCII letter or digit and
contains only letters, digits, dots, underscores or hyphens. This prevents cross-owner
references and directory traversal in metadata. It does not authorize access to files.
Storage and its policies remain outside this phase.

`jobtrack_private.touch_updated_at()` runs as **SECURITY INVOKER**. It only changes the
current row. `jobtrack_private.record_application_status()` needs **SECURITY DEFINER**
because the caller cannot write history. Granting history INSERT to clients would let them
fabricate events. The function is limited to an AFTER row trigger on `public.applications`
and checks its table, operation and trigger context. It derives owner, application and
status values solely from OLD and NEW, rejects identity changes, and performs no dynamic SQL.

Both functions pin the search path to `pg_catalog, pg_temp`, with temporary objects last.
The history function qualifies the table, type and aggregate references. The private
schema and function execution rights are revoked from all three client principals.
The trigger executes as part of the authorized parent write. Clients cannot call it as
a public RPC or attach it to unrelated tables. A failed append aborts the parent change.

The previous global identity exposed gaps caused by other users' activity. The new trigger
increments the highest event number for the same owner and application. Parent-row writes
serialize transitions and the unique index rejects duplicates. Time ties are resolved by
that local number. A repeat status adds no event. History records actual writes by the
owner, including manual stage changes. It cannot prove that an interview or offer occurred
outside JobTrack.

## Index review

The profile primary key and unique settings owner key cover single-row lookups. Each other
table already has an owner-leading key or index. Applications have owner/status, owner/date
and owner/company indexes. Recruiter lookup uses the owner/company/ID key. Interviews
and tasks use owner/application indexes plus partial indexes for upcoming and pending items.
The existing history index is now **unique** on `(user_id, application_id, event_no)`.
It supports the next-number lookup and ordered reads. No duplicate or standalone owner
indexes were added. See [the schema index inventory](database-schema.md#indexes-and-query-patterns).

## Hosted verification

The [hosted report](hosted-verification.md) records the 31 policies, effective grants,
and 36 denied anonymous requests. Real two-user JWT isolation tests are pending.

## Local verification

From `web/`, connect `psql` to an empty, disposable local PostgreSQL 15+ cluster as a
setup role able to create roles and switch to them. Run the files in one session.

```sh
psql -X -v ON_ERROR_STOP=1 -f docs/tests/rls-bootstrap.sql -f supabase/migrations/20261224114525_jobtrack_initial.sql -f docs/tests/rls-authorization.sql -f docs/tests/migration-integrity.sql
```

The canonical migration was tested on disposable PostgreSQL 18.4. The setup role
created two synthetic Auth IDs. Authorization checks ran under `SET LOCAL ROLE anon` or
`authenticated`. The test verifies that the active roles are neither superusers nor
RLS bypass roles and that RLS is active. Invoker helpers assert exact row counts and
SQLSTATE values. An unexpected result raises an exception. After success, discard the
entire test cluster.

| Test | Local result |
| --- | --- |
| Anonymous access on every table | All four operations rejected with `42501`. |
| Authenticated role with NULL identity | No visible or writable rows. Inserts rejected. |
| Users A and B | Both created and read their own graph. Own edits succeeded. Cross-user reads, edits and permitted deletes affected zero rows. |
| Forged owners, upsert, transfer, system fields | Rejected with `42501`. |
| Duplicate profiles/settings and invalid goals | Rejected with `23505` or `23514`. |
| Cross-owner links and mismatched company | Rejected with `23503`. A linked company could not be deleted. |
| History | Direct writes rejected. Initial and changed stages recorded exactly once. Rollback restored both tables. |
| Unlinking and deletion | Optional IDs cleared. Child cascades worked. The other user's graph survived. |

**Limits.** The local `auth.uid()` reads a synthetic claim. This validates PostgreSQL
authorization under simulated roles. The local tests cannot establish hosted JWT verification or storage access.
The hosted catalog and anonymous API checks are documented separately. Two simultaneous status updates passed on separate local connections. A role with RLS bypass or table ownership remains privileged. Review
the hosted grant graph and API configuration separately before deployment.

## References

- [Supabase RLS and Auth identity](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase column privileges](https://supabase.com/docs/guides/database/postgres/column-level-security)
- [PostgreSQL policy semantics](https://www.postgresql.org/docs/current/sql-createpolicy.html)
- [PostgreSQL function privileges and search paths](https://www.postgresql.org/docs/current/sql-createfunction.html)
