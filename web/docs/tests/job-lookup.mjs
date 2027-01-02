import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load-ts.mjs";

const target = load("features/applications/lookup-target");
const { planLookup } = target;
const { createLookupLimiter, descriptionText, retrievePosting } = load("server/job-lookup", {
  "../features/applications/lookup-target": target,
});

const gh = "https://job-boards.greenhouse.io/acme/jobs/123?tracking=1#top";
const lever = "https://jobs.eu.lever.co/acme/12345678-1234-1234-1234-123456789ABC/apply?source=test";
const id = "12345678-1234-1234-1234-123456789abc";
const json = value => Response.json(value);

test("constructs only fixed provider API paths and canonical public URLs", () => {
  assert.deepEqual(planLookup(gh), { provider: "Greenhouse", board: "acme", id: "123",
    endpoint: "https://boards-api.greenhouse.io/v1/boards/acme/jobs/123",
    publicUrl: "https://job-boards.greenhouse.io/acme/jobs/123" });
  assert.equal(planLookup(lever).endpoint, "https://api.eu.lever.co/v0/postings/acme/" + id + "?mode=json");
  assert.equal(planLookup(lever).publicUrl, "https://jobs.eu.lever.co/acme/" + id);
  assert.equal(planLookup(lever.replace("jobs.eu.", "jobs.")).endpoint, "https://api.lever.co/v0/postings/acme/" + id + "?mode=json");
});

test("unsupported, spoofed, internal and traversal URLs never trigger outbound calls", async () => {
  let calls = 0;
  for (const url of [null, {}, "https://linkedin.com/jobs/view/123", "http://127.0.0.1:54321",
    "http://169.254.169.254/latest/meta-data", "https://boards.greenhouse.io.evil.com/acme/jobs/123",
    "https://user@boards.greenhouse.io/acme/jobs/123", "https://boards.greenhouse.io:443/acme/jobs/123",
    "https://boards.greenhouse.io/internal/jobs/123", "https://boards.greenhouse.io/%2e%2e/jobs/123",
    "https://boards.greenhouse.io/../jobs/123", "https://boards.greenhouse.io/acme/jobs/123/extra",
    "https://boards.greenhouse.io\\@evil.com/acme/jobs/123", "https://boards.greenhouse.io/acme/jobs/12\n3",
    "https://jobs.lever.co/acme/" + id + "/apply/extra", "https://boards.greenhouse.io/acme",
    "https://boards.greenhouse.io/acme/jobs/123?" + "x".repeat(2048)]) {
    assert.equal(planLookup(url), null, String(url));
    assert.equal((await retrievePosting(url, async () => { calls++; return json({}); })).ok, false);
  }
  assert.equal(calls, 0);
});

test("normalizes Greenhouse's job response without treating salary or status as user preferences", async () => {
  const result = await retrievePosting(gh, async (url, options) => {
    assert.equal(url, planLookup(gh).endpoint);
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    assert.equal(options.cache, "no-store");
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(options.headers, { Accept: "application/json" });
    return json({ id: 123, title: "Salesforce Developer", company_name: "Acme Corporation",
      location: { name: "Ahmedabad" }, content: "&amp;lt;p&amp;gt;Develop Apex &amp;amp; LWC.&amp;lt;/p&amp;gt;&amp;lt;p&amp;gt;Salary ₹6,00,000&amp;lt;/p&amp;gt;",
      absolute_url: "http://127.0.0.1/admin" });
  });
  assert.equal(result.ok, true);
  assert.equal(result.companyIsBoardName, false);
  assert.equal(result.fields.company, "Acme Corporation");
  assert.equal(result.fields.role, "Salesforce Developer");
  assert.equal(result.fields.location, "Ahmedabad");
  assert.match(result.fields.description, /Apex & LWC/);
  assert.match(result.fields.description, /Salary ₹6,00,000/);
  assert.equal(result.fields.url, planLookup(gh).publicUrl);
  for (const field of ["mode", "status", "salaryMin", "salaryMax"]) assert.equal(field in result.fields, false);
});

test("normalizes Lever with explicit workplace type, company slug warning and requirements", async () => {
  const result = await retrievePosting(lever, async () => json({
    id, text: "Engineer", categories: { location: "India" }, workplaceType: "hybrid",
    descriptionPlain: "Build systems.", lists: [{ text: "Requirements", content: "<li>Apex</li>" }],
    additionalPlain: "Flexible hours", salaryRange: { min: 100000, max: 200000 },
  }));
  assert.equal(result.ok, true);
  assert.equal(result.companyIsBoardName, true);
  assert.equal(result.fields.company, "acme");
  assert.equal(result.fields.mode, "Hybrid");
  assert.match(result.fields.description, /Requirements[\s\S]*Apex[\s\S]*Flexible hours/);
  assert.equal("salaryMin" in result.fields, false);
});

test("handles unavailable, redirected, invalid, oversized and mismatched payloads", async () => {
  for (const response of [new Response(null, { status: 404 }), new Response(null, { status: 429 }),
    new Response(null, { status: 302, headers: { location: "http://127.0.0.1/" } }),
    new Response("<html>oops</html>", { headers: { "content-type": "text/html" } }),
    new Response("invalid", { headers: { "content-type": "application/json" } }),
    new Response("{}", { headers: { "content-type": "application/json", "content-length": "900000" } }),
    json({ id: 124, title: "Wrong job" }), json({ id: 123, title: "" }),
    json({ id: 123, title: "Engineer", content: "x".repeat(600000) })]) {
    const result = await retrievePosting(gh, async () => response);
    assert.equal(result.ok, false);
    assert.match(result.error, /paste/i);
  }
  assert.equal((await retrievePosting(gh, async () => { throw new Error("Private network info"); })).ok, false);
  const cancelled = { value: false };
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(600000)); },
    cancel() { cancelled.value = true; } });
  assert.equal((await retrievePosting(gh, async () => new Response(stream, { headers: { "content-type": "application/json" } }))).ok, false);
  assert.equal(cancelled.value, true);
});

test("description conversion is plain text, bounded and tolerant of numeric entities", () => {
  assert.equal(descriptionText("<style>bad</style><p>Hi &#x1f600; &amp; bye</p><script>alert(1)</script>"), "Hi 😀 & bye");
  assert.equal(descriptionText("x".repeat(5000)).length, 4000);
  assert.equal(descriptionText("&lt;p&gt;Hello&lt;/p&gt;"), "Hello");
});

test("best-effort quotas are account-separated and bounded globally", () => {
  const allow = createLookupLimiter();
  for (let i = 0; i < 5; i++) assert.equal(allow("a", 1000), true);
  assert.equal(allow("a", 1000), false);
  for (let i = 0; i < 55; i++) assert.equal(allow("other-" + i, 1000), true);
  assert.equal(allow("b", 1000), false);
  assert.equal(allow("a", 62000), true);
});

test("server action verifies session and recovery before network access", async () => {
  let context = null, recovery = false, calls = 0;
  const { lookupJobPosting } = load("server/job-lookup-actions", {
    "./auth": { getAccountContext: async () => context },
    "./recovery": { hasRecovery: async () => recovery },
    "./job-lookup": { planLookup, createLookupLimiter, retrievePosting: async () => { calls++; return { ok: true }; } },
  });
  assert.equal((await lookupJobPosting(gh)).ok, false);
  context = { user: { id: "owner" } };
  recovery = true;
  assert.equal((await lookupJobPosting(gh)).ok, false);
  recovery = false;
  assert.equal((await lookupJobPosting("https://example.org")).ok, false);
  assert.equal(calls, 0);
  for (let i = 0; i < 5; i++) assert.equal((await lookupJobPosting(gh)).ok, true);
  assert.equal((await lookupJobPosting(gh)).ok, false);
  assert.equal(calls, 5);
});
