import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load-ts.mjs";

const types = load("types/application");
const fields = load("features/applications/fields");
const metrics = load("features/analytics/metrics", { "@/types/application": types, "../applications/fields": fields });
const { advanced, distribution, productivity } = load("features/analytics/insights", {
  "@/types/application": types, "../applications/fields": fields, "./metrics": metrics,
});
const { csv, safeUrl } = load("features/account/export");
const { applicationPage } = load("features/applications/filtering");
const today = "2026-12-27";
const row = { id: "a", date: "2026-12-12", status: "Interview", company: "Example", source: null, resume: null, mode: "Remote" };
const change = (status, previous, day) => ({ applicationId: "a", status, previous, day, at: day + "T12:00:00Z" });

test("closed stage durations, missing transitions and distinct outcomes", () => {
  const events = [
    change("Applied", null, row.date), change("Interview", "Applied", "2026-12-14"),
    change("Offer", "Screening", "2026-12-20"), change("Interview", "Offer", "2026-12-22"),
  ];
  events.forEach((event, index) => { event.eventNo = index + 1; });
  const data = advanced([row], events, null, today, 0);
  assert.equal(data.interviewRate, 100);
  assert.equal(advanced([row], [events[0], { ...events[1], eventNo: 3 }], null, today, 0).stages.find(stage => stage.status === "Applied").count, 0);
  assert.equal(data.firstResponse.median, 2);
  assert.equal(data.stages.find(stage => stage.status === "Interview").count, 0);
  assert.equal(data.stages.find(stage => stage.status === "Applied").average, 2);
  assert.equal(advanced([row], [], null, today, 0).interviewRate, 0);
  assert.equal(advanced([], [], null, today, 0).rejectionRate, null);
  assert.equal(distribution([]).average, null);
  assert.equal(distribution([8, 2, 4, 6]).median, 5);
  assert.equal(advanced([row], [change("Rejected", null, "2026-12-01")], null, today, 0).firstResponse.count, 0);
});

test("source attribution, filters and comparisons require eligible samples", () => {
  const rows = Array.from({ length: 15 }, (_, index) => ({
    ...row, id: String(index), source: index < 5 ? "Indeed" : index < 10 ? "Referral" : null,
    date: index < 10 ? today : "2026-12-18",
  }));
  const events = rows.slice(0, 5).map(record => ({ ...change("Interview", null, today), applicationId: record.id }));
  const data = advanced(rows, events, "2026-12-21", today, 0);
  assert.equal(data.prior.total, 5);
  assert.equal(data.insights.some(item => item.text.includes("Indeed")), true);
  assert.equal(advanced(rows.slice(0, 4), events, null, today, 0).insights.length, 0);
  assert.equal(advanced(rows.slice(0, 9), events, null, today, 0).insights.some(item => item.text.includes("Indeed")), false);
  assert.equal(advanced(rows, events, null, today, 0).source.find(item => item.name === "Unknown").total, 5);
  assert.equal(applicationPage(rows, { query: "", source: "Unknown" }, "date", false, 1).count, 5);
  assert.equal(data.weeks[0].count, 10);
  assert.equal(data.months[0].count, 10);
});

test("weekly score caps contributions, counts unique days and excludes future dates", () => {
  assert.equal(productivity([], [], today, 10).score, 0);
  assert.equal(productivity([today, today, "2026-12-28"], [today], today, 4).score, 38);
  assert.equal(productivity([today], [today], today, null).score, 20);
  const dates = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"];
  assert.equal(productivity(dates, dates, today, 4).score, 100);
});

test("CSV handles Unicode, line breaks, quotes and formula prefixes", () => {
  const data = csv("name,notes", [{ name: 'Zoë, "A"', notes: "line\nnext" }, { name: "  =2+2", notes: "+123" }]);
  assert.equal(data, '\uFEFFname,notes\r\n"Zoë, ""A""","line\nnext"\r\n"\'  =2+2","\'+123"');
  for (const name of ["@sum", "-1", "\tvalue", "\rnext", "\u200b=1"]) assert.ok(csv("name", [{ name }]).includes('"\''));
  assert.equal(safeUrl("https://example.com/job?token=secret#private"), "https://example.com/job");
  assert.equal(safeUrl("https://example.com/storage/v1/object/sign/resumes/key?token=x"), null);
});
