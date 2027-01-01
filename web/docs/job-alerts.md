# Personalized job alerts

Go to Discover Jobs, add your supported public employer boards, and save confirmed skills or a preferred role in your recommendation profile. Enable personalized job alerts, optionally change **Matching preferences**, and choose **Check for alerts** or **Refresh jobs**.

- Minimum skill coverage uses the recognized technical mentions calculation from [recommendations](recommendations.md). A preferred-role match can qualify when coverage is unavailable, not when the known score is below your threshold. Location alone never qualifies.
- **Require all filled preferences** requires each configured role, location, work mode and title-based experience signal. Missing provider metadata does not count as a match.
- The first successful check can deliver existing openings that match. Subsequent checks create alerts for previously undelivered matching provider IDs, not necessarily newly published jobs. A changed recommendation profile may qualify previously unalerted postings.
- The digest shows successful, failed and limited boards, new alerts, inbox capacity and last successful check. Failed or incomplete feeds do not remove old alerts or prove that a posting closed. Last seen reflects retrieval, not ongoing availability. Scores reflect the profile at the first alert.
- Read, mark unread, mark all active alerts read, snooze for 24 hours, unsnooze or dismiss. Snoozed unread alerts return after their snooze expires. The Discover Jobs sidebar shows active unread alerts. Click View posting to visit the original site; Apply & track is available when the job is in the latest successful feed. Already tracked jobs are excluded from new alerts and removed on the next check. Verify availability with the employer.
- The inbox retains up to 100 alerts and the ledger up to 2,000 distinct delivered IDs. Dismissal keeps the ID in the bounded ledger; old IDs can eventually fall out of the ledger. Pending alerts are protected from eviction by new matches; mark older alerts read or dismiss them to make space. **Clear alert history** resets both the inbox and deduplication, so matches can appear again.

The opt-in, preferences, digest, alert metadata and duplicate history are stored in the current browser under the verified account ID. No raw résumé text, credentials, full job description, email delivery or notification service is stored or used. Other accounts have separate keys. Clearing browser storage removes this data; it does not sync across devices. On browsers supporting Web Locks, simultaneous tab updates are serialized; older browsers use best-effort synchronous local storage.

No background or scheduled network refresh is enabled; no email, push notification, Vercel cron or paid API is required. Alerts are generated only after an explicit request using the existing authenticated, bounded provider fetch. Provider quotas for scheduled delivery are not verified; do not assume automatic delivery with the tab closed.

Tests: `node --test docs/tests/job-alerts.mjs`. Isolated Playwright: `npm run test:e2e -- phase17.spec.ts` (uses synthetic local alert data without provider network calls). No migration required.
