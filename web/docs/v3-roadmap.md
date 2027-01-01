# JobTrack V3 — Job discovery and capture

**Goal:** remove repetitive data entry, then surface relevant roles and track real submissions. Keep the existing free-first Next.js/Supabase/Vercel architecture. V2 remains preserved by the v2.0.0 tag; reviewed increments are merged into main. Each independently usable increment gets a feature branch and a pull request into main; the maintainer merges manually. Start the next dependent increment from the merged main. No paid API or automated external submission is required.

## Planned pull requests

| Phase | Deliverable | Acceptance / dependencies |
| --- | --- | --- |
| 12.1 | Quick capture: pasted posting text or link, editable draft, source inference, Saved default | Existing save RPC, no migration; parser tests, local browser save and isolation |
| 12.2 | Duplicate detection and durable posting identity | Owner-scoped canonical provider IDs (LinkedIn, Indeed, Greenhouse, Lever); warnings for old records and unknown URLs, transactional unique index for newly identified postings; retry and RLS tests. No historical backfill. |
| 12.3 | Supported job URL import | Greenhouse and Lever individual public posting APIs; editable metadata and paste fallback; bounded response, timeout, strict host/path allowlist, no arbitrary URL fetch or redirects to private destinations. Ashby board-list evaluation remains Phase 14. |
| 13 | Chrome/Edge capture extension | Free unpacked extension: public Greenhouse/Lever/Ashby JSON-LD when available, LinkedIn/Indeed/Naukri direct link-only capture; minimal host permissions, user-reviewed draft, no scraping behind login, no credentials or résumé in URL, no broad background access; free unpacked installation |
| 14 | Discover Jobs workspace | Opt-in browser-local employer catalog with public Greenhouse and Lever feeds, search, location, work mode and freshness filters, bookmarks and editable capture; deduplication, bounded refresh and rate limits. Ashby evaluated but deferred until durable posting identity support. [Guide](discover-jobs.md). |
| 15 | Résumé profile and recommendations | Select a private résumé and explicitly consent to browser-local PDF.js extraction; editable skills/roles/location/work mode/experience, transparent recognized skill coverage and preference signals; unscored missing descriptions. [Guide](recommendations.md). No external AI transfer, invented hiring probabilities or salary guesses |
| 16 | Apply and track | Create or reuse Saved from a discovered posting, open original employer application, explicitly confirm actual submission from Discover or Applications; date/history and duplicate protection. [Guide](apply-and-track.md). No automated external submission or extension confirmation detection. |
| 17 | Personal job alerts | Opt-in browser-local alerts on explicit board refresh, skill/role criteria, digest, unread counts, read/snooze/dismiss, bounded deduplication, provider failure and freshness. [Guide](job-alerts.md). Scheduled and email delivery deferred until verified free quotas and infrastructure. |
| 18 | Final release | Full local logic, SQL and browser regression, isolation, responsive UX, accessibility, preview and production smoke gates; update documentation and tag only with maintainer approval |
| 19 | Discover UX and relevance | Results-first sections, improved profile matching and alert review. |
| 20 | India-wide Jooble search | Optional server-only API key, manual search and bounded pagination, local profile ranking and prefilled capture. Live provider access requires verification. |
| 21 | Additional employer providers | Himalayas remote employer feeds (India filter), Ashby link-only capture because aggregation is unsupported. |
| 22 | Unified search, durable cross-platform duplicate detection and caching | Reuse supported provider APIs and capture. |
| 23 | Search shortcuts and capture | LinkedIn, Google Jobs, Indeed and Naukri links. |
| 24 | Cross-source recommendations | Profile-based ranking; optional Groq after free allowance verification. |
| 25 | Alerts and release testing | Optimize job alerts and verify release before tagging. |

## Design rules

- Source imports are suggestions, not proof that the user applied. Never infer submission from a click.
- Keep INR expectations distinct from advertised compensation, including unknown or foreign currency.
- Reuse existing application validation, links, idempotent saves, account isolation and task/history behavior.
- Respect provider terms, availability and permitted endpoints. No universal LinkedIn/Naukri/Indeed API is assumed; paste and explicit user capture remain fallbacks.
- Never send résumé contents to a third-party service without explicit permission; do not put sensitive data into logs or query strings.
- Database migrations must be additive, tested in a disposable database, reviewed and applied independently by the maintainer before a dependent production deployment. No hosted writes in automated tests.
- Stop and report unavailable API access or free-plan constraints rather than introduce paid dependencies silently.

## Review gates

Each PR includes focused tests, static checks, migration notes if required, and a short review checklist. Run authenticated browser tests only with the existing isolated local Supabase stack and dedicated test accounts. Keep the production database, main branch, deployment settings and legacy archive unchanged until the maintainer explicitly promotes changes. Later phases depend on earlier merged interfaces; the table is a roadmap, not a claim that features have been implemented.
