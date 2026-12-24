# JobTrack 2.0

JobTrack 2.0 uses Next.js 16 App Router, React 19, strict TypeScript 5 and Tailwind CSS 4.
The frontend runs without credentials or paid services. Use `web/` as the Vercel project root.

## Frontend

- `/` includes the landing page, product preview, FAQ and a link to the demo.
- `/login`, `/register`, `/forgot-password` and `/reset-password` preview account forms with React Hook Form and Zod validation. Account actions and Google sign-in are disabled.
- `/demo` shows sample activity, current status, recent applications, interview counts and weekly progress.
- `/demo/applications` supports search, filters, sorting, pagination, details, editing and confirmed deletion. The table scrolls horizontally on narrow screens.
- `/demo/pipeline` supports dragging between seven stages with dnd-kit. Use the status selector on each card for keyboard access.
- `/demo/analytics` shows weekly and monthly Recharts trends, the conversion funnel, current status and company totals. Expand View counts for a text alternative.
- `/demo/settings` controls theme, weekly goal and demo reset. Profile editing and notifications are unavailable.
- Recruiters, Interviews, Calendar and Résumé have upcoming pages.

## Demo behavior

The demo starts with 16 fictional records and a weekly goal of 10. Use sample values only.
The workspace holds changes in memory across client-side navigation. Refreshing or leaving
the workspace discards edits. Reset restores the original records and goal after confirmation.
Only the theme preference is saved locally. The frontend does not use authentication, a database or backend APIs.

Current status includes every record. Submission totals and trends exclude roles only ever saved.
The week starts on Monday in the browser's local time zone. Interviews and offers use recorded
status history. The conversion funnel counts offers only when an interview was recorded first.
The upcoming count uses scheduled interview dates for roles currently in the Interview stage.

## Architecture

- `src/types/application.ts` defines record, company, recruiter, interview and history types.
- `src/features/workspace/` owns the demo provider, sample records, updates, derived metrics and navigation.
- `src/features/applications/` contains shared controls, editor and detail view.
- `src/features/analytics/` contains shared summaries and lazily loaded charts.
- `src/components/` contains the theme control, dialogs, panels, headers and loading states.
- `src/app/demo/` contains the workspace layout, pages and upcoming routes.

## Local development

Use Node.js 22 (tested with 22.18.0) and npm. Start at the repository root on `develop-v2`.

```sh
cd web
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Stop the server with Ctrl+C.
Run the following from `web/` before review.

```sh
npm run lint
npx tsc --noEmit
npm run build
```

Run `npm start` after a successful build to preview production locally.

## Supabase setup

The landing page, account previews and demo run without Supabase. The clients validate
configuration only when called. No page currently calls them.

1. Open the Supabase project and find the project URL in Connect and the publishable key in Settings → API Keys.
2. From `web/`, copy `.env.example` to `.env.local` if the local file does not exist.
   In PowerShell use `Copy-Item .env.example .env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` to the HTTPS project origin and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the key starting with `sb_publishable_`.
4. Restart `npm run dev` after changes. Keep the template empty and local values out of Git.

For Vercel, set both variables in Project Settings → Environment Variables for each
deployment environment that uses Supabase. Next.js embeds public values during the build,
so rebuild after changing them. Never put a secret key, service-role key or database
password in a public variable.

### Client responsibilities

- `src/lib/supabase/client.ts` exports `createClient()` for browser code. The SSR package
  reuses the browser instance. Automatic token refresh and URL session detection are disabled.
- `src/lib/supabase/server.ts` exports an async `createClient()` for server code. Call it
  within a request. It awaits Next.js cookies and creates a request-scoped client.
  Server Components can read cookies. Only Server Actions and Route Handlers can write them.
- `src/lib/supabase/config.ts` validates both public values without including them in errors.

Both clients use the generated `Database` type. The demo remains independent of Supabase.
Authentication and session refresh are disabled.

## Database migrations

The [canonical migration](supabase/migrations/20261224114525_jobtrack_initial.sql) creates nine tables and 31 ownership
policies in one transaction. The SQL drafts in `docs/` are historical references.
The pinned Supabase CLI 3.8.0 uses `supabase/config.jsonc` for local configuration.
The CLI is linked to jobtrack-v2. Migration `20261224114525` is deployed.
The [hosted verification report](docs/hosted-verification.md) covers the catalog, anonymous
access and type checks. The project owner confirmed that both test users signed in and
that own-record creation, reading and updating, cross-user isolation, forged ownership
prevention, foreign-key checks and status history checks passed. Deletion and cleanup
passed, leaving neither test account with visible application records.

From `web/`, run `npm ci` and `npx supabase --version`. With a Docker-compatible runtime,
use `npx supabase start` for a fresh local stack. Create future migrations with
`npx supabase migration new descriptive_name`. After applying migrations locally,
generate public types with `npx supabase gen types typescript --schema public`.
Check the output before replacing `src/types/database.ts`.

The [migration workflow](docs/database-migrations.md) describes testing with standalone
PostgreSQL, safe type generation and the Phase 2.5 approval and deployment
procedure. Never run the test bootstrap or fixtures against a hosted project.
See the [schema](docs/database-schema.md) and [security guide](docs/database-security.md)
for the field mappings, grants and tests.

## Source layout

| Path | Responsibility |
| --- | --- |
| `public/` | Static files served from the site root |
| `src/app/` | Routes, layouts, metadata and global styles |
| `src/components/` | Reusable UI shared across features |
| `src/features/` | Domain-specific UI, logic, hooks and types |
| `src/hooks/` | React hooks shared across features |
| `src/lib/` | Shared utilities safe for browser and server |
| `src/server/` | Server-only integrations, data access and private configuration |
| `src/types/` | TypeScript contracts shared across domains |

Use `@/` for imports rooted at `src/`. Keep routes thin and move code into shared
folders only when multiple consumers need it. Use kebab-case for feature directories,
PascalCase for React components, and camelCase for functions. Follow App Router
filenames such as `page.tsx` and `layout.tsx`. Each shared folder has a short guide
to its boundaries.
