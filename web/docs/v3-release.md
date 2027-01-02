# JobTrack V3 release checklist

The release candidate includes the merged capture, duplicate prevention,
browser extension, employer discovery, recommendation, apply-and-track and
job-alert increments. Phases 20–25 add Jooble India search, Himalayas, unified search, platform shortcuts, cross-source recommendations and alerts. [Phase 26](phase-26.md) adds local header parsing, mobile navigation and a simpler editor. Phases 25 and 26 require no additional migration or paid service.

## Pull request gate

- [ ] Verify dependency audit, lint, Next route type generation, TypeScript,
  explicit local logic tests, extension tests and fixture production build.
- [ ] Verify the standalone PostgreSQL 17 SQL regression job starts from a new
  container, runs all migrations and checks and removes the container.
- [ ] Verify the full Chromium job passes with zero skipped or flaky tests,
  including authenticated two-account isolation. These tests use real local
  Supabase, synthetic fixtures and no live employer calls.
- [ ] Reload extension 0.2.0. Try a link-only posting with a pasted header, check that edits survive filling and confirm that saving requires review.
- [ ] At 320 and 390 px check the phone navigation, editor actions, stage picker and dark theme. Verify existing salary values survive edits in a workspace export.
- [ ] Review the PR and manually merge into main. Verify the checks on main.

## Production gate (maintainer only)

- [ ] From web/, verify the linked project and `npx supabase migration list --remote`.
  All 13 migrations should be present, ending with 20270102100000_indeed_india_identity.
  Inspect `npx supabase db push --remote --dry-run`. Do not apply unexpected
  migrations or run test fixtures on production.
- [ ] Verify the Vercel production branch is main, root directory web/, and
  the deployment is Ready for the exact merged commit. Preserve the V2 tag.
- [ ] Check configured Jooble search, a supported employer board and alert checks with your own account. Use a saved role and location, verify strong-only filtering, canonical links and duplicate suppression. Verify Capture application creates an editable Saved draft; do not assume an application was submitted.
- [ ] Check the public landing page, demo and authentication redirect.
  Hosted account isolation, OAuth, email and signed URL delivery are separate
  environment checks; local coverage does not prove production behavior.
- [ ] Publish the v3.0.0 tag and GitHub release from the verified main commit.
  Retain legacy-v1 and develop-v2 plus v2.0.0. Delete only feature branches
  proven merged, with maintainer approval; do not force-push or rewrite history.

## Scope and limitations

Discovery is opt-in and refresh-based, not a universal search engine. Public
Greenhouse, Lever, Himalayas and Jooble feeds may be incomplete, cached or unavailable. Jooble is optional and quota-limited; external platform searches and Ashby remain link-only. Alerts check on explicit requests only. No external job
submission happens automatically; an explicit confirmation records an actual
submission. The extension is unpacked, not a published store listing.
Profiles, bookmarks and alerts are scoped by account in the current browser,
not synchronized to another device; sign-out is not a storage wipe. Do not
share a browser profile with untrusted users. Clear local preferences if needed.
Live external provider availability, Google OAuth, email delivery, physical
devices and browsers beyond Chromium are not established by these CI tests.
