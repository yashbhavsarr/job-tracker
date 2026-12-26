import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { load } from "./load-ts.mjs";

const fields = load("features/applications/fields");
const interview = load("features/interviews/model", { "../applications/fields": fields });
const model = load("features/tasks/model", {
  "../applications/fields": fields,
  "../interviews/model": interview,
  "../interviews/calendar-dates": load("features/interviews/calendar-dates", { "./model": interview }),
});
const validation = load("features/tasks/validation", { zod: { z }, "./model": model });

test("date-only deadlines, local midnight, DST and completed tasks", () => {
  const tz = process.env.TZ;
  try {
    process.env.TZ = "America/New_York";
    const now = Date.parse("2026-03-08T05:30:00Z");
    const task = { date: "2026-03-08", at: null, completedAt: null };
    assert.equal(model.taskView(task, now), "Today");
    assert.equal(model.taskView({ ...task, at: "2026-03-08T05:01:00Z" }, now), "Overdue");
    assert.equal(model.taskView({ ...task, at: "2026-03-09T01:00:00Z" }, now), "Today");
    assert.equal(model.taskView({ ...task, date: "2026-03-07", completedAt: "2026-03-07T11:00:00Z" }, now), "Completed");
    assert.equal(model.postpone({ ...task, at: "2026-03-07T07:30:00Z" }, "2026-03-07", 1), null);
    assert.deepEqual(model.postpone(task, "2024-02-28", 1), { date: "2024-02-29", at: null });
    assert.deepEqual(model.postpone(task, "2026-12-31", 1), { date: "2027-01-01", at: null });
  } finally {
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  }
});

test("summary covers all pages but only returns five actionable tasks", () => {
  const now = Date.parse("2026-01-12T12:00:00Z");
  const tasks = Array.from({ length: 23 }, (_, i) => ({
    id: String(i), date: "2026-01-01", at: null, completedAt: i < 3 ? "2026-01-02" : null,
  }));
  const result = model.taskSummary(tasks, now);
  assert.equal(result.counts.Overdue, 20);
  assert.equal(result.counts.Completed, 3);
  assert.equal(result.actionable.length, 5);
  assert.ok(result.actionable.every(task => !task.completedAt));
});

test("rejects forged ownership, reserved follow-up titles and invalid deadlines", () => {
  const task = {
    action: "create", requestId: "898eb5f5-be56-4f57-93b0-e2f87061a540",
    fields: { title: "Review", category: "assessment", priority: "medium", description: "",
      date: "2026-01-01", at: null, applicationId: null },
  };
  assert.ok(validation.taskChange.safeParse(task).success);
  assert.ok(!validation.taskChange.safeParse({ ...task, user_id: "foreign" }).success);
  for (const fields of [{ title: model.managedTitle }, { date: "2026-02-29" }, { category: "unknown" }]) {
    assert.ok(!validation.taskChange.safeParse({ ...task, fields: { ...task.fields, ...fields } }).success);
  }
});
