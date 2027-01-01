# Discover Jobs

Open Discover Jobs in the authenticated sidebar. Add the employer display name and the public **board homepage** URL (not an individual listing), e.g. `https://job-boards.greenhouse.io/<board-token>` or `https://jobs.lever.co/<site-name>`. The name is your label; verify it when capturing an application. EU Lever boards use `https://jobs.eu.lever.co/<site-name>`.

- Add up to three boards and click Refresh jobs. Each refresh retrieves up to 100 postings per board. Large or truncated feeds are clearly identified; this is not exhaustive job-market search.
- Filter by keyword, location, known/unknown work mode, recent provider activity or bookmarks. Greenhouse supplies update dates, not necessarily original publish dates. Lever dates and work-mode metadata may be absent. Unknown metadata is never inferred.
- Enable **Job alerts** to build an unread inbox of new matching postings on each refresh. [Alert settings and limits](job-alerts.md).
- Use **Apply & track** to create or reuse a Saved record, open the employer posting, and confirm actual submission. [Workflow](apply-and-track.md).
- Bookmark a listing or capture it into an editable Saved draft. Confirm missing work mode and employer, review duplicates and save. Existing application history, idempotent RPC and database uniqueness remain in use. Descriptions are included when available; oversized Greenhouse rich feeds fall back to lightweight listings. To complete a missing description, use Fetch job details within the editor. [Résumé-based recommendations](recommendations.md) use available text.
- Board preferences and bookmark IDs are scoped to the account in local browser storage; they are not synchronized across devices. Bookmarks filter loaded jobs, and are not a separate cached job listing. Actual saved applications persist in Supabase.
- The authenticated server action constructs only fixed provider endpoints, omits credentials, rejects redirects, and imposes time, body-size, row-count and best-effort per-process refresh quotas. It performs no writes or background refresh. A failed board does not prevent other boards from loading.

Provider documentation: [Greenhouse Job Board API](https://docs.greenhouse.io/job-board), [Lever Postings API](https://github.com/lever/postings-api), [Ashby public job board API](https://developers.ashbyhq.com/docs/public-job-posting-api). Ashby was evaluated but deferred until its canonical posting identity can be made durable in the database; current duplicate enforcement covers Greenhouse and Lever. No paid key, scraping of signed-in boards, or application submission is implemented.

No database migration is required. Run the deterministic discovery logic tests from `web/` with `node --test docs/tests/discovery.mjs`. They mock provider responses; they do not access real employer feeds or hosted data.
