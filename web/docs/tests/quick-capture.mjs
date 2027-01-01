import assert from "node:assert/strict";
import { test } from "node:test";
import { captureSource, parseJobCapture, postingUrl } from "../../src/features/applications/quick-capture.ts";

test("extracts explicit labels, source and mode without inventing salary expectations", () => {
  const draft = parseJobCapture("Job title: Salesforce Developer\r\nCompany: Acme\r\nLocation: Ahmedabad\r\nWork mode: Hybrid\r\nSalary: ₹600000\r\nJob URL: https://www.naukri.com/job-listings-example");
  assert.equal(draft.role, "Salesforce Developer");
  assert.equal(draft.company, "Acme");
  assert.equal(draft.location, "Ahmedabad");
  assert.equal(draft.mode, "Hybrid");
  assert.equal(draft.source, "Naukri");
  assert.match(draft.description, /Salary: ₹600000/);
  assert.equal("salaryMin" in draft, false);
  assert.equal("status" in draft, false);
});

test("a pasted link supplies only URL and known source; no network lookup is implied", () => {
  assert.deepEqual(parseJobCapture("https://www.linkedin.com/jobs/view/123"), {
    url: "https://www.linkedin.com/jobs/view/123", source: "LinkedIn",
  });
  assert.equal(captureSource("https://naukri.com.example.org/jobs"), undefined);
  assert.equal(captureSource("https://evil-linkedin.com/jobs"), undefined);
  assert.equal(parseJobCapture("https://example.org/jobs/10").source, "");
});

test("missing, conflicting and oversized labels require user review", () => {
  const draft = parseJobCapture("Company: Acme\nCompany: Other\nJob title: " + "x".repeat(121) + "\nWork mode: Flexible\n" + "z".repeat(15000));
  assert.equal(draft.company, undefined);
  assert.equal(draft.role, undefined);
  assert.equal(draft.mode, undefined);
  assert.equal(draft.description.length, 4000);
});

test("rejects unsafe URLs and preserves user-supplied job IDs", () => {
  for (const url of ["javascript:alert(1)", "file:///tmp/x", "https://user:pass@example.com", "https://example.com/\na", "https:example.com", "not a URL"]) {
    assert.equal(postingUrl(url), "");
  }
  assert.equal(postingUrl("https://example.com/job?id=123"), "https://example.com/job?id=123");
  assert.equal(parseJobCapture("Role: Engineer", "https://jobs.lever.co/acme/123").source, "Company website");
});
