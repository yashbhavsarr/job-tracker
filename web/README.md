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
Only the theme preference is saved locally. There is no authentication, database or backend API.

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

## Environment

When connecting Supabase, copy `.env.example` to `.env.local` beside `package.json`.
In PowerShell, use `Copy-Item .env.example .env.local` on first setup.
Fill in the project URL in `NEXT_PUBLIC_SUPABASE_URL` and the publishable key
in `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Restart the dev server after edits.

Next.js bundles public values into browser code at build time. Never put a secret
or service-role key in a `NEXT_PUBLIC_` variable. Keep the tracked template blank.
Use the same public variable names in Vercel project settings before building.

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
