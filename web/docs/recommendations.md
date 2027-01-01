# Résumé-based recommendations

Discover Jobs → Recommendation profile:

1. Choose an available résumé version from your private library, or enter skills manually. Check the consent box and click **Extract suggested skills** to read the selected PDF.
2. Review suggestions. Edit the comma-separated skill list and optional role, location, work-mode and experience preferences. Click **Save recommendation profile**.
3. Refresh employer boards. Use Best skill match, Relevant to my profile, experience level and the existing discovery filters. Capture an opening as a Saved application using the existing editor; selecting a résumé for recommendations does not attach it to applications automatically.

PDF parsing uses PDF.js and a version-pinned same-origin worker generated during npm install/dev/build. The server verifies the current account, recovery state, résumé ownership, private path and size before generating a 60-second signed URL. The browser reads the PDF without rendering it, submitting it elsewhere, retaining its source bytes or storing full text. Limit: 5 MB, first 10 pages or 60,000 text characters, timed fetch/parse. PDF.js has no OCR here; scanned, encrypted or incompatible documents may require manual entry. No external AI API, model or paid subscription.

Only reviewed skills and preferences are saved under an account-scoped key in the current browser's local storage. They do not sync between devices and may remain on a shared browser until **Clear profile** is used. No source PDF, signed URL, identity attribute or raw résumé text is saved. You can clear a profile independently of your original résumé.

Skill coverage = matched recognized terms / all recognized technical terms mentioned in available job title and description, rounded to a percent. The vocabulary is finite and includes manually added terms. This is not a probability of getting hired, a complete requirements assessment or a claim that every mentioned skill is required. Missing or unrecognized descriptions are unscored; preference signals are separate, and experience levels are based only on explicit title terms such as junior or senior. Actual qualifications, years, salary and eligibility must be reviewed manually.

Greenhouse rich list retrieval uses its public content option; if the response exceeds 2 MB, retry the lightweight feed once and leave descriptions unavailable. Lever descriptions remain limited to 4,000 characters. No per-posting background API requests, scraping, or automatic submission.

Local tests: `node --test docs/tests/recommendations.mjs docs/tests/discovery.mjs`. The synthetic PDF test exercises PDF.js with a generated document. The isolated browser test covers selecting a private uploaded résumé and reviewing extracted skills. No migration required.
