# Discover Jobs

Open Discover Jobs in the authenticated sidebar. Job results is the default view; use Employer boards to connect sources, Recommendation profile to edit your preferences, and Job alerts to manage the inbox. Add the employer display name and the public **board homepage** URL (not an individual listing), e.g. `https://job-boards.greenhouse.io/<board-token>` or `https://jobs.lever.co/<site-name>`. The name is your label; verify it when capturing an application. EU Lever boards use `https://jobs.eu.lever.co/<site-name>`.

- Add up to eight boards. Enter a keyword and location in Job results, select sources, and click Search jobs. An empty keyword retrieves employer boards only. Each refresh retrieves up to 100 postings per board. Large or truncated feeds are clearly identified; this is not exhaustive job-market search.
- Filter by keyword, location, known/unknown work mode, recent provider activity or bookmarks. Greenhouse supplies update dates, not necessarily original publish dates. Lever dates and work-mode metadata may be absent. Unknown metadata is never inferred.
- Enable **Job alerts** to build an unread inbox of new matching postings on each refresh. [Alert settings and limits](job-alerts.md).
- Use **Apply & track** to create or reuse a Saved record, open the employer posting, and confirm actual submission. [Workflow](apply-and-track.md).
- Bookmark a listing or capture it into an editable Saved draft. Confirm missing work mode and employer, review duplicates and save. Existing application history, idempotent RPC and database uniqueness remain in use. Descriptions are included when available; oversized Greenhouse rich feeds fall back to lightweight listings. To complete a missing description, use Fetch job details within the editor. [Résumé-based recommendations](recommendations.md) use available text.
- Board preferences and bookmark IDs are scoped to the account in local browser storage; they are not synchronized across devices. Bookmarks filter loaded jobs, and are not a separate cached job listing. Actual saved applications persist in Supabase.
- The authenticated server action constructs only fixed provider endpoints, omits credentials, rejects redirects, and imposes time, body-size, row-count and best-effort per-process refresh quotas. It performs no writes or background refresh. A failed board does not prevent other boards from loading.

Provider documentation: [Greenhouse Job Board API](https://docs.greenhouse.io/job-board), [Lever Postings API](https://github.com/lever/postings-api), [Ashby public job board API](https://developers.ashbyhq.com/docs/public-job-posting-api). Ashby now supports link-only employer boards (see below); current duplicate enforcement covers Greenhouse and Lever. No paid key, scraping of signed-in boards, or application submission is implemented.

Phase 22 requires migration `20270101120000_discovery_identity.sql` before deployment. Run the deterministic discovery logic tests from `web/` with `node --test docs/tests/discovery.mjs`. They mock provider responses; they do not access real employer feeds or hosted data.

## India search (Jooble)

Use **Job results** to search Jooble and connected employer boards in one results list. Select India-wide search to use only Jooble. Use my preferences fills only your preferred role and location; no résumé, skill list, account identifier, or private application data is sent to Jooble. Results are ranked locally across loaded pages and connected boards. Recommended is an optional filter. Provider counts may differ from usable listings.

Setup: request an India API key at [Jooble API](https://in.jooble.org/api/about), review the applicable terms and quota, and set `JOOBLE_API_KEY` as a server-only environment variable in Vercel (or `.env.local` for local testing). Never use a `NEXT_PUBLIC_` variable or commit the key. The feature is disabled without configuration. The provider documents a shared 100-request daily free allowance per country key; uncached manual searches and page requests count. Successful results are cached per account and query for five minutes per server process. Limits may change. The application additionally limits each server process to three searches per account and fifteen total per minute; multiple serverless instances can have separate windows. There is no scheduled search or automatic pagination.

Open the provider's original listing or capture a prefilled Saved application and review it. JobTrack detects previously saved Jooble listing URLs in the current account; new or URL-changed Jooble, Himalayas and Ashby records receive canonical identities; old rows are not backfilled. Exact cross-source company/title/location similarities are flagged for review, not automatically merged. Employer-board alerts, bookmarks and Apply & track remain unchanged. No automated submission. Actual live coverage and key access require maintainer verification.

Run `node --test docs/tests/jooble.mjs` for mocked provider, validation, quota, and account-access tests.

## Additional employer sources (Phase 21)

- **Himalayas**: add a company page such as `https://himalayas.app/companies/<company-slug>/jobs` (use the real slug from Himalayas). Explicit Refresh jobs retrieves its first page of India-filtered remote postings, up to 20. No key required for modest usage. The keyless allowance is shared across callers; optionally set a free server-only `HIMALAYAS_API_KEY` from https://himalayas.app/signup/developer. JobTrack limits uncached remote-feed requests to five per minute per server process. Listings link to the original provider application URL with visible attribution. Expired listings are removed from results, responses cached for five minutes per server process, and provider limits are respected. Confirm actual eligibility and availability on the original posting.
- **Ashby**: save `https://jobs.ashbyhq.com/<board-name>` as a link-only employer board. Open the board and use the browser capture extension on an individual posting, or paste its link into Applications. Ashby [does not support aggregation through its public Job Postings API](https://developers.ashbyhq.com/docs/integration-partners); JobTrack makes no Ashby feed requests.
- Himalayas jobs support profile ranking, bookmarks and prefilled Saved capture, with local URL tracking. Apply & track remains limited to Greenhouse and Lever; Phase 25 adds Himalayas alerts and first-page Jooble alerts through Check for alerts. New sources use prefilled capture. The catalog supports eight boards, loaded in batches of three.

See the [Himalayas API docs](https://himalayas.app/docs/remote-jobs-api) and [terms](https://himalayas.app/terms). No mandatory additional credentials are needed. Live provider availability needs verification.


## Search external platforms (Phase 23)

In Job results, enter a job keyword and optional location, or use **Use my preferences** to fill them. **Search other platforms** opens LinkedIn, Google Jobs, Indeed India or Naukri in a new tab using those entered terms (India if location is blank). These are navigation links, not integrated job feeds; the sites control the results and may request sign-in, normalize a query, or change their search URLs. JobTrack does not fetch their results, request API keys, send your full profile or résumé, or generate alerts from their listings.

After finding an individual posting, return to Discover Jobs and select **Capture a posting**. Paste the posting URL and optional labelled text into Quick import; fill and review missing details. Alternatively, use the [free browser extension](../../extension/README.md) on compatible individual job URLs. From Google Jobs, open the original posting before capturing it. Browser capture is link-only for LinkedIn, Indeed and Naukri; review the draft before saving. Capture defaults to Saved and does not imply submission.

Phase 23 adds support for the `in.indeed.com/viewjob?jk=…` hostname in the extension and canonical posting identity. Apply `20270102100000_indeed_india_identity.sql` before deployment. No existing rows are backfilled. Reload the unpacked extension after pulling its updated files.
