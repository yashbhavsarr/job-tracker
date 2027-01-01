# Phase 12.3 — Import individual job postings

In Applications → Quick import, paste an individual Greenhouse or Lever posting link and select **Fetch job details**. Inspect the preview, select **Use fetched details**, review the editable draft and save. The draft starts as Saved; a lookup does not apply to the job or create a record.

| Provider | Supported link example | Retrieved fields |
| --- | --- | --- |
| Greenhouse | `https://job-boards.greenhouse.io/example/jobs/123` (also boards.greenhouse.io) | Role, company name when supplied, location, description |
| Lever | `https://jobs.lever.co/example/12345678-1234-1234-1234-123456789abc` (also EU and /apply links) | Role, board name as an unverified employer suggestion, location, description, explicit workplace type when supplied |

The examples are illustrative, not real postings. The provider may omit fields or close a job. Review the employer name and choose a work mode when none was returned. Advertised compensation is not a salary expectation and is never copied into expectation fields. JobTrack does not follow URLs supplied in an API response. The generated public link excludes tracking parameters to preserve the earlier duplicate identity logic.

LinkedIn, Indeed, Naukri, Ashby and arbitrary company sites use the existing text/link fallback for this increment. Ashby board-list ingestion is evaluated during job discovery.

## Security and free-plan behavior

- Verified signed-in account required; recovery sessions cannot look up jobs.
- Only direct individual public posting endpoints documented by [Greenhouse](https://docs.greenhouse.io/job-board.html) and [Lever](https://github.com/lever/postings-api) are requested. No credentials, application contents, résumé or account identifiers are sent in outgoing requests.
- Fixed API host and strict board/ID grammar, HTTPS GET only, no redirects, six-second request deadline and 512 KiB streamed-response cap. JSON is validated against the requested ID. Descriptions are plain text capped to the existing field length.
- Best-effort per-instance limits of five retrievals/account/minute and sixty total/minute. Serverless instances do not share these limits; provider quotas and availability still apply. No background jobs, paid APIs or database migration.
- Provider errors and unsupported links offer the paste/manual fallback. User explicitly reviews the preview before changing draft fields; lookup never writes records.
- Tests use synthetic provider responses and no external traffic. The local-only E2E suite checks the unsupported-provider fallback and existing save flow.
