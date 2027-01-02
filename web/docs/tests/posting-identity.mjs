import assert from "node:assert/strict";
import { test } from "node:test";
import { duplicateMatches, postingIdentity } from "../../src/features/applications/posting-identity.ts";

test("provider identity is stable across tracking parameters, host aliases and fragments", () => {
  for (const url of ["https://linkedin.com/jobs/view/123", "https://www.linkedin.com/jobs/view/salesforce-developer-123/?tracking=abc#top", "http://in.linkedin.com/jobs/view/123"]) {
    assert.equal(postingIdentity(url), "linkedin:123");
  }
  assert.equal(postingIdentity("https://www.indeed.co.in/viewjob?from=search&jk=ABCDEF0123456789"), "indeed:abcdef0123456789");
  assert.equal(postingIdentity("https://in.indeed.com/viewjob?jk=ABCDEF0123456789"), "indeed:abcdef0123456789");
  assert.equal(postingIdentity("https://in.indeed.com.evil.test/viewjob?jk=ABCDEF0123456789"), null);
  assert.equal(postingIdentity("https://in.indeed.com/jobs?vjk=ABCDEF0123456789"), null);
  assert.equal(postingIdentity("https://job-boards.greenhouse.io/acme/jobs/987?gh_src=xyz"), "greenhouse:acme:987");
  assert.equal(postingIdentity("https://jobs.lever.co/acme/12345678-1234-1234-1234-123456789ABC"), "lever:jobs.lever.co:acme:12345678-1234-1234-1234-123456789abc");
});

test("ambiguous and unrecognized links are only review suggestions", () => {
  for (const url of ["", "https://example.com/careers", "https://linkedin.com.example.org/jobs/view/123", "https://user@linkedin.com/jobs/view/123", "https://linkedin.com/jobs/view/123/other", "https://linkedin.com/jobs/search?currentJobId=123", "https://indeed.com/viewjob?jk=abcdef0123456789&jk=0123456789abcdef", "https://linkedin.com:443/jobs/view/123", "https://indeed.com/viewjob?redirect=https://site.example/?jk=abcdef0123456789"]) {
    assert.equal(postingIdentity(url), null, url);
  }
  assert.notEqual(postingIdentity("https://linkedin.com/jobs/view/123"), postingIdentity("https://linkedin.com/jobs/view/124"));
});

test("matches are scoped to supplied records, excluding the edited record", () => {
  const fields = { company: "Acme", role: "Engineer", url: "https://linkedin.com/jobs/view/123" };
  const records = [
    { id: "1", company: "Other", role: "Developer", url: "https://linkedin.com/jobs/view/123?x=1", postingIdentity: "linkedin:123" },
    { id: "2", company: " acme ", role: "ENGINEER", url: "", postingIdentity: null },
    { id: "3", company: "Other", role: "Developer", url: "https://linkedin.com/jobs/view/123?x=2" },
    { id: "4", company: "Other", role: "Different", url: "https://linkedin.com/jobs/view/124" },
  ];
  assert.deepEqual(duplicateMatches(fields, records).map(m => [m.record.id, m.blocked]), [["1", true], ["2", false], ["3", false]]);
  assert.deepEqual(duplicateMatches(fields, records, "1").map(m => m.record.id), ["2", "3"]);
  assert.deepEqual(duplicateMatches(fields, []), []);
});

test("generic URL matches require review, not a unique identity", () => {
  const fields = { company: "Acme", role: "Engineer", url: "https://example.com/careers#jobs" };
  const result = duplicateMatches(fields, [{ id: "a", company: "Acme", role: "Analyst", url: "https://example.com/careers" }]);
  assert.equal(result[0].reason, "Same posting link");
  assert.equal(result[0].blocked, false);
});

test("new discovery providers use explicit listing identifiers", () => {
  assert.equal(postingIdentity("https://in.jooble.org/jdp/-123?x=1"),"jooble:-123");
  assert.equal(postingIdentity("https://jooble.org/jdp/-123"),"jooble:-123");
  assert.equal(postingIdentity("http://jooble.org/jdp/-123"),null);
  assert.equal(postingIdentity("https://himalayas.app/companies/acme/jobs/developer/apply"),"himalayas:acme:developer");
  assert.equal(postingIdentity("https://jobs.ashbyhq.com/acme/12345678-1234-1234-1234-123456789ABC/application"),"ashby:acme:12345678-1234-1234-1234-123456789abc");
  assert.equal(postingIdentity("https://jobs.ashbyhq.com/acme"),null);
});
