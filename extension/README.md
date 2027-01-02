# JobTrack browser capture (Chrome / Edge)

Free, unpacked Manifest V3 extension. No store account, subscription, API key, npm build or separate backend required. The extension targets the official JobTrack deployment at https://jobtrack-v2-one.vercel.app; it is not published to a browser store.

## Install after merging and deploying Phase 13

1. Pull the latest main branch of this repository (or download its ZIP and extract it).
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Enable Developer mode, choose **Load unpacked**, and select the repository's `extension/` folder.
4. Pin JobTrack in your toolbar and sign in to JobTrack in the same browser profile.

On updates, pull the latest files and click Reload on the extensions page. Version 0.1.1 adds the Indeed India individual posting hostname.

## Capture a job

After updating the unpacked extension, click **Reload** on the browser’s Extensions page. Open an individual posting and click JobTrack. For a link-only posting, copy the job header first and paste it into **Paste job details**. Include the employer and role on separate lines, followed by location and work mode. Click **Fill empty fields** and review the suggestions. The pasted text becomes the job description, up to 4,000 characters. Remove private details before sharing the draft.

Click **Open in JobTrack**. In the Quick import dialog, click **Use browser capture**, complete any missing fields and choose Saved or Applied yourself. Save when ready. Existing duplicate checks still apply.

- Greenhouse, Lever (including EU) and Ashby: capture public JSON-LD JobPosting metadata when present and unambiguous; otherwise capture the link.
- LinkedIn, Indeed (US/India, including in.indeed.com) and Naukri: direct posting URL capture only. No scraping signed-in content. Editable fields can be filled in the popup or JobTrack.
- Other job boards, search pages or unsupported URLs: use JobTrack's existing paste/URL Quick import.

The pending draft lasts up to ten minutes, is scoped to the newly opened tab, and is removed when accepted, discarded, or the tab closes. If prompted to sign in, sign in in that same tab and then open Applications → Quick import within ten minutes. If the tab or draft is lost, reopen the job and capture again. A captured job is not proof of submission.

## Privacy and checks

The toolbar uses temporary active-tab access. Only a user's explicit click reads allowed public posting metadata. A fixed content script on JobTrack's dashboard transfers a reviewed draft to the new tab; no posting data goes in URLs, persistent extension storage, cookies, form fields on employer sites, or third-party services. No résumé, login credential, salary preference or account ID is captured. No browser automation submits applications.

Run from the repository root:

```sh
node --test extension/tests/*.test.mjs
```

The web application also has payload validation and an isolated local browser regression for the review-and-save flow. Real job boards may change their markup or restrict access; metadata capture is best effort.
