import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load-ts.mjs";

const model = load("features/discover/jooble-model");
const server = load("server/jooble", {
  "server-only": {}, "./job-lookup": load("server/job-lookup"), "../features/discover/jooble-model": model,
});
const discovery = load("features/discover/model", { "../applications/posting-identity": load("features/applications/posting-identity") });
const query = { keywords: "Salesforce Developer", location: "Ahmedabad, India", page: 1 };
const listing = { id: 123, title: "Salesforce Developer", company: "Acme", location: "Ahmedabad",
  link: "https://in.jooble.org/jdp/-9876543210123456789?ref=example", snippet: "<p>Apex &amp; LWC</p>", updated: "2027-01-01T00:00:00.1234567" };

test("valid bounded search inputs and safe individual Jooble links", () => {
  assert.deepEqual(model.parseJoobleQuery({ ...query, keywords: " Salesforce   Developer " }), query);
  for (const input of [null, { ...query, page: 6 }, { ...query, page: "1" }, { ...query, keywords: " " },
    { ...query, location: "" }, { ...query, keywords: "x".repeat(121) }, { ...query, location: "India\nother" }])
    assert.equal(model.parseJoobleQuery(input), null);
  assert.equal(model.jooblePosting(listing.link).id, "jooble:-9876543210123456789");
  for (const url of ["http://in.jooble.org/jdp/23", "https://in.jooble.org.evil.com/jdp/23", "https://in.jooble.org@evil.com/jdp/23",
    "https://in.jooble.org:443/jdp/23", "https://in.jooble.org/jdp/23/../99", "https://in.jooble.org/jdp/%32", "https://in.jooble.org/api/secret"])
    assert.equal(model.jooblePosting(url), null);
});

test("normalizes provider data, deduplicates by URL and never assumes salary or work mode", () => {
  const result = server.normalizeJooble({ totalCount: 30, jobs: [listing, {...listing, link: listing.link + "&x=1"},
    {...listing, link: "https://evil.com/jdp/4"}, {...listing, company: ""}] }, 1);
  assert.equal(result.ok, true);
  assert.equal(result.jobs.length, 1);
  const job = result.jobs[0];
  assert.equal(job.description, "Apex & LWC");
  assert.equal(job.date, "2027-01-01");
  assert.equal(job.dateKind, "Updated");
  assert.equal(job.mode, undefined);
  assert.equal(job.url, listing.link);
  assert.equal(discovery.captureJob(job).source, "Other");
  assert.equal(discovery.captureJob(job).status, undefined);
  assert.equal(server.normalizeJooble({ totalCount: "30", jobs: [] }, 1).ok, false);
});

test("fetch is fixed, bounded, and does not follow redirects or expose keys in errors", async () => {
  const result = await server.retrieveJooble(query, "fixture-key", async (url, options) => {
    assert.equal(url, "https://in.jooble.org/api/fixture-key");
    assert.deepEqual(JSON.parse(options.body), { ...query, ResultOnPage: 20 });
    assert.equal(options.method, "POST"); assert.equal(options.redirect, "error"); assert.equal(options.cache, "no-store");
    assert.equal(options.credentials, "omit"); assert.ok(options.signal instanceof AbortSignal);
    return Response.json({ totalCount: 1, jobs: [listing] });
  });
  assert.equal(result.ok, true);
  const forbidden = async () => { assert.fail("fetch should not run"); };
  assert.equal((await server.retrieveJooble(query, "../secret", forbidden)).ok, false);
  assert.equal((await server.retrieveJooble({...query, page: 99}, "fixture-key", forbidden)).ok, false);
  for (const response of [new Response(null,{status:403}), new Response(null,{status:429}),
    new Response(null,{status:302,headers:{location:"http://127.0.0.1"}}), new Response("invalid"),
    Response.json({ jobs: [], totalCount: 0, extra:"x".repeat(600000) })]) {
    const failed = await server.retrieveJooble(query, "fixture-key", async () => response);
    assert.equal(failed.ok, false); assert.doesNotMatch(failed.error, /fixture-key/);
  }
  const failed = await server.retrieveJooble(query, "fixture-key", async () => { throw new Error("fixture-key"); });
  assert.equal(failed.ok, false); assert.doesNotMatch(failed.error, /fixture-key/);
});

test("search quotas and authorization fail closed before making requests", async () => {
  const allow = server.createJoobleLimiter();
  for (let i=0;i<3;i++) assert.equal(allow("one", 100), true);
  assert.equal(allow("one", 100), false);
  for (let i=0;i<12;i++) assert.equal(allow("other"+i, 100), true);
  assert.equal(allow("last", 100), false);
  assert.equal(allow("one", 60100), true);
  let account = null, recovery = false, key = null, calls = 0;
  const { searchJooble } = load("server/jooble-actions", {
    "./auth": { getAccountContext: async () => account },
    "./recovery": { hasRecovery: async () => recovery },
    "./jooble": { createJoobleLimiter: server.createJoobleLimiter, joobleKey: () => key,
      retrieveJooble: async () => { calls++; return { ok:true, jobs:[], total:0, page:1 }; } },
    "../features/discover/jooble-model": model,
  });
  assert.equal((await searchJooble(query)).ok, false);
  account = {user:{id:"owner"}}; recovery = true;
  assert.equal((await searchJooble(query)).ok, false);
  recovery = false;
  assert.equal((await searchJooble(query)).ok, false);
  key = "fixture";
  assert.equal((await searchJooble({...query, page:0})).ok, false);
  assert.equal(calls, 0);
  for (let i=0;i<3;i++) assert.equal((await searchJooble(query)).ok, true);
  assert.equal((await searchJooble(query)).ok, false);
  assert.equal(calls, 1);
  account = {user:{id:"other"}};
  assert.equal((await searchJooble(query)).ok, true);
  assert.equal(calls, 2);
});
