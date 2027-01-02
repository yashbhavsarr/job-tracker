# Phase 26 · Smart capture and mobile release plan

## Implementation prompt

Make JobTrack fast to use on a phone. A job seeker should be able to copy a job header from LinkedIn, paste it in Quick import or the browser extension, review a Saved draft and track it once. Keep direct lookup limited to the existing public APIs. Never read private page content, send pasted text to a model, submit an application or write a record without review. Preserve ownership, duplicate checks, existing data, accessible navigation and both themes.

## Plan and acceptance criteria

1. Share one deterministic parser between the browser and extension. Prefer explicit labels, infer only recognizable header patterns and leave ambiguous fields for review. Provide an actionable alternative when a link cannot be fetched. Keep the extension's permissions unchanged.
2. Put company, role and work details first. Move reusable templates to a separate action and remove salary controls. Existing amounts must survive unrelated edits and exports. New drafts and copies start without salary.
3. Improve navigation across the workspace, mobile job cards, filters, form controls and scrolling dialogs. Keep actions reachable, long content readable and focus visible. Preserve desktop tables and keyboard shortcuts.
4. Test parser ambiguity, extension parity, manual corrections, duplicate checks, historical data and account isolation. Check small screens in light and dark mode, lint, type generation, TypeScript, logic suites and a production build. Run authenticated browser and SQL checks with disposable Supabase in CI.
5. Review the PR before merging. After deployment reload the unpacked extension and try a pasted job header. No new schema, service key or migration is required for this phase.

## Maintenance

From web, run `node scripts/sync-capture.mjs` after changing the capture parser. The extension ships a standalone copy because Chrome loads it independently. A parity test catches drift.
