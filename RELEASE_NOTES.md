# JobTrack 2.0.0

JobTrack now brings applications, interviews, contacts, résumés and tasks together in a private workspace. Try the sample workspace at [JobTrack demo](https://jobtrack-v2-one.vercel.app/demo).

- Track applications through seven stages with a searchable table, Kanban board, templates and status history.
- Schedule interview rounds, check conflicts and manage tasks in a shared calendar. Choose reminder categories, snooze alerts and review today's agenda.
- Link recruiters and private PDF résumé versions to applications. Compare outcomes using recorded history and current résumé links.
- Review response and conversion rates, weekly goals and source breakdowns. Search across records and export CSV or JSON.
- Use light or dark themes, keyboard navigation and compact mobile layouts.

## Salary expectations

New entries use INR with Indian digit grouping. Existing USD amounts retain their original currency. Select **Replace with INR** to enter a new range. Exports include separate currency columns. The editor assumes neither a conversion rate nor a pay period.

## Release requirements

Keep the Vercel project root at `web/`. Verify the target project and migration history, then apply [the INR migration](web/supabase/migrations/20261228090000_inr_expectations.sql) before deploying the client. Confirm the new RPC and verify salary saves, exports, account isolation, recovery and private PDF access on the target environment. Google sign-in requires provider configuration.

Phase 10 passed 44 logic tests, 11 disposable SQL regression scripts and 27 Chromium tests across runs. A local connection reset interrupted the full browser run. The affected upload test passed on rerun. Lint, TypeScript, production build and diff checks passed. The production dependency audit reported zero vulnerabilities at that time.
