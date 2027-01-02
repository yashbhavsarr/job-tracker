# JobTrack 3.0

JobTrack helps job seekers manage applications, interviews and follow-ups in one private workspace. [Open JobTrack](https://jobtrack-v2-one.vercel.app/) · [Explore the sample workspace](https://jobtrack-v2-one.vercel.app/demo) · [Release notes](RELEASE_NOTES.md)

[V3 implementation roadmap](web/docs/v3-roadmap.md) · [Install the free browser capture extension](extension/README.md)

## Workspace

- **Personalized job alerts** — Opt in to a local inbox of new matching postings when checking supported employer feeds and configured Jooble India search, with a digest, unread counts, snoozing and deduplication. [Alerts guide](web/docs/job-alerts.md).

- **Apply & track** — Save or reuse a discovered posting before opening the employer application; confirm actual submission without retyping job details. [Workflow](web/docs/apply-and-track.md).

- **Résumé recommendations** — Review browser-local PDF skill suggestions and rank relevant roles using profile preferences and transparent skill coverage. [How matching works](web/docs/recommendations.md).

- **Discover Jobs** — Search public Greenhouse, Lever and Himalayas employer boards plus optional Jooble India results; use external platform shortcuts, profile recommendations, bookmarks and editable capture. [Setup and coverage](web/docs/discover-jobs.md).

- **Applications and pipeline** — Search, filter, sort and move cards across seven stages. Quick import from pasted posting text or supported Greenhouse/Lever links, detect duplicate posting IDs and review possible matches, reuse templates, link recruiters and résumé versions, and review status history.
- **Interviews and tasks** — Schedule rounds, detect conflicts and manage deadlines in a calendar or agenda. Review daily priorities and snooze in-app reminders.
- **Analytics** — Track weekly goals, response rates, conversion and time in each stage. Compare sources and current résumé links using recorded milestones.
- **Productivity** — Search with Ctrl or Cmd + K, export CSV or JSON, and switch between light and dark themes.
- **Mobile workspace** — Use the bottom navigation, jump between pipeline stages and save drafts from the mobile editor. Templates have their own action on Applications. Historical salary data remains available in exports.
- **[Smart capture](web/docs/phase-26.md)** — Paste the job header in Quick import or the extension to suggest company, role, location and work mode locally. Review suggestions before saving.

## Screenshots

Local Chromium captures with sample test records, cropped to remove the development toolbar.

![Light dashboard with application counts, weekly progress and agenda](docs/screenshots/dashboard-light1440.png)

![Dark analytics dashboard with conversion funnel and status distribution](docs/screenshots/analytics-dark1440.png)

## Architecture

The Next.js 16 App Router application lives in **`web/`**, the Vercel project root. It uses React 19, TypeScript, Tailwind CSS 4, React Hook Form, Zod, Recharts and dnd-kit.

| Location | Responsibility |
| --- | --- |
| `web/src/app` | Public pages, isolated demo, authentication routes and protected dashboard |
| `web/src/features`, `components`, `hooks` | Feature interactions, shared UI and browser state |
| `web/src/server`, `lib/supabase`, `types` | Validated server actions, request-scoped Supabase clients and database types |
| `web/supabase/migrations` | Ordered PostgreSQL schema, grants, policies, triggers and transactional functions |

Applications connect companies, recruiters and résumé versions to interviews, tasks and status history. Triggers record transitions. Transactional saves coordinate related records and check edit versions. Reminders derive from activity on demand, with per-user preferences and interaction state.

Supabase Auth supports email verification, password recovery and optional Google OAuth. Server checks verify identity and restrict recovery sessions. PostgreSQL row-level security (RLS) scopes records to owners. Private Storage policies protect PDF paths and short-lived signed URLs provide access. The demo uses independent sample data. [Authentication guide](web/docs/authentication.md) · [Database design](web/docs/database-schema.md)

## Local development

Use Node.js 22.18.0 and npm. For the landing page and demo, run these commands from the repository root.

```sh
cd web
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). For personal accounts, configure a dedicated development Supabase project with the [ordered migrations](web/docs/database-migrations.md) and [Auth redirects and templates](web/docs/authentication.md#manual-supabase-configuration). Copy `web/.env.example` to `web/.env.local` and restart the server.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | HTTPS project origin |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project publishable key |
| `AUTH_RECOVERY_SECRET` | Server-only 32-byte random hex string per environment |
| `GOOGLE_AUTH_ENABLED` | Set to `true` after Google OAuth setup. Default `false` |

Generate the recovery secret locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep local configuration and test credentials out of Git.

## Verification

Run from `web/`. GitHub Actions runs the dependency audit, lint, type generation, logic tests, extension tests and fixture production build on pushes and pull requests. Pull requests and main pushes also run the SQL suite in a disposable PostgreSQL 17 container and the full Chromium suite with disposable local Supabase accounts. The explicit logic test list excludes the hosted isolation script.

```sh
npm audit --audit-level=moderate
npm run lint
npx next typegen && npx tsc --noEmit
node --test docs/tests/{analytics,application-reliability,apply-tracking,auth-authorization,browser-capture,calendar,discovery,interviews,job-alerts,job-lookup,posting-identity,productivity,quick-capture,recommendations,recruiters,reminders,resumes,salary,tasks}.mjs
npm run build
node --test ../extension/tests/*.test.mjs
```

The test command uses Bash brace expansion. For Chromium, follow the [local Supabase and two-account setup](web/e2e/README.md), then run `npm run test:e2e:install` and `npm run test:e2e`. Run SQL fixtures only in a [disposable PostgreSQL cluster](web/docs/database-migrations.md#testing-without-docker). On Linux with Docker, `bash scripts/test-sql.sh` creates and destroys its own isolated container. See [release checklist](web/docs/v3-release.md) for the production gates and limitations.

| Phase 10 verification | Result |
| --- | --- |
| Logic | 44 passed |
| Disposable PostgreSQL | 11 regression scripts passed across 10 migrations |
| Playwright | 27 passed across runs, including console and hydration checks |
| Lint, TypeScript, production build and diff check | Passed |

The browser suite covered empty and populated workspaces at 360, 768, 1024 and 1440px. A local connection reset interrupted a résumé test, which passed on rerun. See the [V3 release checklist](web/docs/v3-release.md) for hosted verification. The V2 results above are historical, not proof of the current V3 browser run.
