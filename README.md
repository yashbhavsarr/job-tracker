# JobTrack

A responsive job application tracker built with plain HTML, CSS and JavaScript. It retains the original Supabase PostgreSQL and Auth connection and the original application fields.

## Run locally

Serve the extracted folder using any static HTTP server. On Windows, open the folder in VS Code and use Live Server, or run `python -m http.server 8000` in the project folder and open http://localhost:8000. No Node installation or build step is required.

## Features

- Landing page with feature previews, FAQ, demo and signup calls to action
- Supabase email/password registration, login, password reset, and profile display name
- Overview with application statistics, a selectable activity period, current stage distribution and recent applications
- Create, edit, delete, search, sort and filter applications; lists are paginated
- Pipeline board with drag-and-drop status updates and keyboard/mobile-friendly editing
- Analytics: six-month activity, status distribution, company breakdown and current stage percentages
- CSV export with formula-injection protection
- Demo mode uses browser-local example data; no account required; it never writes to Supabase
- Error handling, loading indicators, confirmation dialogs, responsive navigation, reduced-motion support

## Backend setup

The existing publicly usable Supabase URL and publishable key are in app.js; no service-role keys are used. For a different Supabase project, replace both values.

The application expects an `applications` table with `id`, `company`, `role`, `status`, `applied_on`, and server-enforced row ownership. The original app relied on RLS and a default owner ID, so the new version retains that contract. Do not use this app with an unprotected table. For a *new, empty* Supabase project, see `supabase-setup.sql`. For an existing project, check its schema and policies rather than blindly running setup.

Enable Email authentication in Supabase. Add your actual deployed Site address (and the local address, if needed) to Supabase Auth's Redirect URLs, so confirmations and password resets can return to the app. Email confirmation requirements are controlled by the project's Auth settings.

## Verification

Tested locally in a browser: landing page, demo dashboard, new application, edit status, searchable/filterable application list, pipeline and analytics rendering, deletion confirmation. Cloud sign-in, database ownership policies and emails require a real verified account and configuration; they have not been independently verified. No live account data was modified.
