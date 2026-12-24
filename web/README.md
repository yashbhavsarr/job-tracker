# JobTrack 2.0

Phase 0 provides a minimal App Router shell. It runs without credentials or paid services.
The stack is Next.js 16, React 19, strict TypeScript 5, Tailwind CSS 4 and ESLint 10.
Supabase is planned for the backend. The SDK is not installed yet.
For future Vercel deployment, use `web/` as the project root.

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
