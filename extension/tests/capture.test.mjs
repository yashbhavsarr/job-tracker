import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { normalizePostingLink, normalizeCapture, chooseMetadata, readPublicMetadata } from "../capture.js";

const gh = "https://boards.greenhouse.io/acme/jobs/123?utm_source=test#top";
const posting = normalizePostingLink(gh);
test("only explicit individual posting links, no tracking or credentials", () => {
  assert.equal(posting.url, "https://job-boards.greenhouse.io/acme/jobs/123");
  assert.equal(normalizePostingLink("https://www.linkedin.com/jobs/view/engineer-123?tracking=1").url, "https://www.linkedin.com/jobs/view/123");
  assert.equal(normalizePostingLink("https://www.indeed.co.in/viewjob?jk=0123456789abcdef&foo=1").url, "https://www.indeed.co.in/viewjob?jk=0123456789abcdef");
  assert.deepEqual(normalizePostingLink("https://in.indeed.com/viewjob?jk=0123456789ABCDEF&foo=1"), { url: "https://in.indeed.com/viewjob?jk=0123456789abcdef", provider: "Indeed", metadata: false });
  assert.equal(normalizePostingLink("https://in.indeed.com.evil.test/viewjob?jk=0123456789abcdef"), null);
  assert.equal(normalizePostingLink("https://in.indeed.com/jobs?q=developer&vjk=0123456789abcdef"), null);
  assert.equal(normalizePostingLink("https://jobs.lever.co/acme/12345678-1234-1234-1234-123456789abc/apply").provider, "Lever");
  assert.equal(normalizePostingLink("https://jobs.ashbyhq.com/acme/12345678-1234-1234-1234-123456789abc").provider, "Ashby");
  assert.equal(normalizePostingLink("https://www.naukri.com/job-listings-engineer-123?foo=1").metadata, false);
  for (const url of ["https://boards.greenhouse.io.evil.com/acme/jobs/123", "https://user@boards.greenhouse.io/acme/jobs/123",
    "https://boards.greenhouse.io:443/acme/jobs/123", "https://boards.greenhouse.io/internal/jobs/123",
    "https://boards.greenhouse.io/../jobs/123", "https://www.linkedin.com/jobs/search", "https://www.indeed.com/viewjob?jk=0123456789abcdef&jk=0123456789abcdef",
    "https://127.0.0.1/job", "javascript:alert(1)"]) assert.equal(normalizePostingLink(url), null);
});
test("metadata is bounded, matches the posting and never contains status or salary", () => {
  const candidates = [{ url: gh, role: "Developer", company: "Acme", description: "<p>Apex &amp; LWC</p><script>ignore()</script>", mode: "Remote", salary: 100, status: "Applied" }];
  const result = chooseMetadata(posting, candidates);
  assert.equal(result.role, "Developer");
  assert.equal(result.description, "Apex & LWC");
  assert.equal(result.mode, "Remote");
  assert.deepEqual(Object.keys(result).sort(), ["company","description","location","mode","role","url"]);
  assert.equal(chooseMetadata(posting, [...candidates, ...candidates]).role, "");
  assert.equal(chooseMetadata(posting, [{ ...candidates[0], url: gh.replace("123", "124") }]).role, "");
  assert.equal(chooseMetadata(normalizePostingLink("https://linkedin.com/jobs/view/123"), candidates).role, "");
  assert.equal(normalizeCapture({ url: gh, role: "x".repeat(500), description: "x".repeat(5000) }).role.length, 120);
});
test("injected reader only reads JSON-LD and rejects a changed tab", () => {
  const scripts = [{textContent: JSON.stringify({"@type":"JobPosting",title:"Engineer",hiringOrganization:{name:"Acme"},url:gh,jobLocationType:"TELECOMMUTE"})}];
  const context = { location: { href: gh }, document: { querySelectorAll(selector) {
    assert.equal(selector, 'script[type="application/ld+json"]'); return scripts;
  } }, expected: gh };
  const result = vm.runInNewContext("(" + readPublicMetadata.toString() + ")(expected)", context);
  assert.equal(result[0].role, "Engineer");
  assert.equal(result[0].mode, "Remote");
  context.expected = "https://example.com";
  assert.equal(vm.runInNewContext("(" + readPublicMetadata.toString() + ")(expected)", context).length, 0);
});
test("manifest grants no broad job-board host permission", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  assert.deepEqual(manifest.permissions, ["activeTab","scripting","storage"]);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.externally_connectable, undefined);
  assert.deepEqual(manifest.content_scripts[0].matches, ["https://jobtrack-v2-one.vercel.app/dashboard/*"]);
  assert.equal(manifest.content_scripts[0].all_frames, false);
});
