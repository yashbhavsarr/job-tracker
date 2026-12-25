import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load-ts.mjs";

const { calculateAnalytics, rangeStart } = load("features/analytics/metrics", {
  "@/types/application": load("types/application"),
  "../applications/fields": load("features/applications/fields"),
});

const today = "2026-01-04";
const submission = (id, status = "Applied", date = today) => ({ id, status, date });
const events = (applicationId, ...stages) => stages.map(status => ({ applicationId, status }));

test("counts distinct milestones in recorded order, independently of current status", () => {
  const result = calculateAnalytics([
    submission("a", "Withdrawn"), submission("b", "Interview"), submission("c", "Offer"),
    submission("d", "Rejected"), submission("e"), submission("a", "Withdrawn"),
  ], [
    ...events("a", "Interview", "Interview", "Offer", "Offer", "Withdrawn"),
    ...events("b", "Offer", "Interview"), ...events("d", "Screening", "Rejected"),
    ...events("e", "Applied"), ...events("other", "Interview", "Offer"),
  ], today, "30");
  assert.equal(result.total, 5);
  assert.equal(result.interviewed, 2);
  assert.equal(result.offers, 2);
  assert.equal(result.rejected, 1);
  assert.equal(result.responded, 3);
  assert.equal(result.responseRate, 60);
  assert.equal(result.converted, 1);
  assert.equal(result.conversionRate, 50);
  assert.equal(result.counts.find(item => item.status === "Offer").count, 1);
});

test("empty cohorts and missing interview history have no denominator", () => {
  const empty = calculateAnalytics([], [], today, "all");
  assert.equal(empty.responseRate, null);
  assert.equal(empty.conversionRate, null);
  assert.deepEqual(empty.activity, []);
  const result = calculateAnalytics([submission("a", "Interview")], [], today, "7");
  assert.equal(result.responseRate, 0);
  assert.equal(result.interviewed, 0);
  assert.equal(result.conversionRate, null);
});

test("date ranges include both endpoints, exclude future submissions and retain the weekly goal", () => {
  const rows = [
    submission("a", "Applied", "2025-12-28"), submission("b", "Applied", "2025-12-29"),
    submission("c"), submission("d", "Applied", "2026-01-05"),
  ];
  for (const [range, start, count] of [
    ["7", "2025-12-29", 2], ["30", "2025-12-06", 3], ["90", "2025-10-07", 3], ["all", null, 3],
  ]) {
    assert.equal(rangeStart(today, range), start);
    const result = calculateAnalytics(rows, events("a", "Offer"), today, range);
    assert.equal(result.total, count);
    assert.equal(result.weekly, 2);
    assert.equal(result.offers, range === "7" ? 0 : 1);
    assert.equal(result.activity.reduce((sum, item) => sum + item.count, 0), count);
  }
});

test("activity covers the full dataset and includes empty months", () => {
  const rows = Array.from({ length: 1101 }, (_, i) => submission(String(i), "Applied", "2025-11-01"));
  const result = calculateAnalytics([...rows, submission("new")], [], today, "all");
  assert.equal(result.total, 1102);
  assert.deepEqual(result.activity, [
    { label: "2025-11", count: 1101 }, { label: "2025-12", count: 0 }, { label: "2026-01", count: 1 },
  ]);
});
