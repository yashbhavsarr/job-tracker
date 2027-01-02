# JobTrack 3.0.0 — release candidate

JobTrack V3 makes keeping applications organized easier without requiring paid AI APIs.

- **Smart capture** — Paste a job header in Quick import or the extension. Review suggestions locally and check for duplicate postings before saving.
- **Mobile workspace** — Use quick navigation, compact Discover tabs, a pipeline stage picker and a sticky save bar. The application editor no longer shows templates or salary controls. Templates are available separately and existing amounts remain in exports.
- **Browser capture extension:** free unpacked Chrome/Edge extension with explicit capture, minimal permissions, and a review step.
- **Discover Jobs:** search up to eight connected employer boards (Greenhouse, Lever, Himalayas; Ashby link-only), optional Jooble India results, unified filters, bookmarks and external platform shortcuts.
- **Résumé recommendations:** consent-based, bounded browser-local PDF skill extraction, editable profile, transparent skill coverage and role/location/work-mode/experience evidence with strong and potential matches.
- **Apply & track:** create or reuse a Saved record, visit the employer's original application, then explicitly confirm actual submission.
- **Job alerts:** opt-in browser-local cross-source matching digest, strong-only option, known expiry review, read/snooze/dismiss, and bounded duplicate history.
- **Discovery polish:** results-first navigation, dedicated profile/sources/alert panels, compact job cards, preference-based ranking, tolerant search and a Review inbox for outdated alerts.
- **Release hardening:** disposable PostgreSQL and authenticated Chromium gates in CI, dependency remediation, responsive Discover navigation and indexed membership checks.

No universal job-board search, auto-submission, scheduled/email alerts, mandatory paid API, or cross-device synchronization of local recommendation/board/alert preferences is included. Source descriptions and title signals are not hiring predictions. External posting availability may change.

Before publishing the v3.0.0 tag, follow the [V3 release checklist](web/docs/v3-release.md). Automated checks must pass on the final commit; hosted migration parity and production smoke remain distinct gates. Phase 25 adds no database migration. All 13 existing migrations must be applied before release.

---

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
