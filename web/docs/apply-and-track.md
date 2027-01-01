# Apply and track

On Discover Jobs, choose **Apply & track** on a new or Saved posting. The company, role, location, description, source and original public posting URL are filled automatically. If the employer does not supply a work mode, select it rather than guessing. Review possible duplicates if shown, then **Save & continue**.

JobTrack reuses an exact provider posting ID (including historical URLs without a stored identity) or creates a Saved record via the existing request-id RPC. Ambiguous exact matches are blocked and linked for review. A same-company/role warning must be acknowledged to create a distinct opening. The per-owner unique posting index protects simultaneous saves. No résumé attachment, salary expectation or application submission is inferred; the existing Capture editor is available for additional editing.

**Open employer application** launches the original employer posting in a new tab. Fill out and submit the employer's form yourself. Return to JobTrack, enter the actual submission date and check the confirmation box to record Applied. If you leave or abandon the form, the record stays Saved. You can return to a Saved record in Applications and confirm it there — no browser-local pending state or open tab is required.

Confirmation checks authentication/recovery, owner, valid date, current Saved status and last-read version. Only status and the submission date are changed; existing triggers append status history. A date previously recorded is preserved if the record was moved back to Saved. Repeated confirmation or a later status does not write a second transition or revert the record.

No browser extension confirmation detection is implemented: external sites do not reliably provide proof of successful submission across providers. JobTrack does not fill external forms, submit applications, access external accounts, bypass CAPTCHA or send résumés automatically. No new paid services, database migrations, secrets or background requests are required.

Tests: `node --test docs/tests/apply-tracking.mjs docs/tests/discovery.mjs`. Run `docs/tests/apply-tracking.sql` only on a disposable database with all migrations applied. Isolated local browser coverage: `npm run test:e2e -- phase16.spec.ts` (see [E2E setup](../e2e/README.md)). Never test writes against a hosted database.
