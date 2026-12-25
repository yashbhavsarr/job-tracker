import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { load } from "./load-ts.mjs";

const model = load("features/interviews/model", { "../applications/fields": load("features/applications/fields") });
const dates = load("features/interviews/calendar-dates", { "./model": model });
const validation = load("features/interviews/validation", { zod: { z }, "./model": model });

test("monthly grid handles leap years, Monday alignment and year boundaries", () => {
  assert.equal(dates.shiftMonth("2026-12", 1), "2027-01");
  assert.equal(dates.shiftMonth("2026-01", -1), "2025-12");
  assert.equal(dates.monthCells("2024-02").filter(Boolean).length, 29);
  assert.equal(dates.monthCells("2025-02").filter(Boolean).length, 28);
  assert.equal(dates.monthCells("2024-02").indexOf("2024-02-01"), 3);
  assert.equal(dates.monthCells("2026-03").length, 42);
  assert.equal(dates.validMonth("2026-13"), null);
  assert.equal(dates.validMonth("2026-03)"), null);
  assert.deepEqual(dates.monthBounds("2024-02"), {
    start: "2024-02-01", end: "2024-03-01", from: "2024-01-31T00:00:00Z", until: "2024-03-02T00:00:00Z",
  });
  assert.equal(dates.relativeDay("2027-01-01", "2026-12-31"), "Tomorrow");
  assert.equal(dates.relativeDay("2024-03-01", "2024-02-28"), "In 2 days");
});

test("navigation preserves valid days and clamps month ends across leap years", () => {
  assert.equal(dates.dateInMonth("2024-01-31", "2024-02"), "2024-02-29");
  assert.equal(dates.dateInMonth("2024-02-29", "2025-02"), "2025-02-28");
  assert.equal(dates.dateInMonth("2026-12-31", "2027-01"), "2027-01-31");
  assert.equal(dates.dateInMonth("2026-03-31", "2026-04"), "2026-04-30");
  assert.equal(dates.validDate("2025-02-29"), null);
  assert.equal(dates.validDate("2024-02-29"), "2024-02-29");
  assert.equal(dates.validDate("0001-01-01"), "0001-01-01");
  assert.equal(dates.validDate("9999-12-31"), "9999-12-31");
  assert.equal(dates.validDate("0000-01-01"), null);
  assert.equal(dates.monthCells("9999-12").filter(Boolean).length, 31);
});

test("date-only events stay on their day while timed events cross local month boundaries", () => {
  const tz = process.env.TZ;
  try {
    const events = [
      { id: "date", date: "2026-01-01", at: null },
      { id: "instant", date: null, at: "2026-01-01T00:30:00Z" },
      { id: "late", date: null, at: "2025-12-31T23:59:00Z" },
    ];
    process.env.TZ = "America/New_York";
    assert.deepEqual(dates.groupByDay(events, "2026-01").get("2026-01-01").map(item => item.id), ["date"]);
    process.env.TZ = "Asia/Kolkata";
    assert.deepEqual(dates.groupByDay(events, "2026-01").get("2026-01-01").map(item => item.id), ["date", "late", "instant"]);
  } finally {
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  }
});

test("upcoming order excludes cancelled and completed interviews and resolves repeated DST times", () => {
  const tz = process.env.TZ;
  try {
    process.env.TZ = "America/New_York";
    const events = [
      { id: "second", at: "2026-11-01T06:30:00Z", outcome: "scheduled" },
      { id: "cancelled", at: "2026-11-01T05:00:00Z", outcome: "cancelled" },
      { id: "first", at: "2026-11-01T05:30:00Z", outcome: "scheduled" },
      { id: "between", at: "2026-11-01T05:45:00Z", outcome: "scheduled" },
      { id: "past", at: "2026-10-31T01:30:00Z", outcome: "scheduled" },
      { id: "done", at: "2026-11-01T07:30:00Z", outcome: "completed" },
      { id: "day", date: "2026-11-01", at: null, outcome: "scheduled" },
    ];
    const result = dates.upcomingInterviews(events, Date.parse("2026-11-01T04:30:00Z"));
    assert.deepEqual(result.map(item => item.id), ["day", "first", "between", "second"]);
  } finally {
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  }
});

test("equal-start conflicts require confirmation and exclude the edited or cancelled round", async () => {
  const id = "898eb5f5-be56-4f57-93b0-e2f87061a540";
  const start = "2026-12-01T10:00:00Z";
  const fields = { round: "Screening", date: null, at: start, location: "", url: "", notes: "" };
  const rows = [
    { id, user_id: "owner", outcome: "scheduled", scheduled_at: start },
    { id: "cancelled", user_id: "owner", outcome: "cancelled", scheduled_at: start },
    { id: "different", user_id: "owner", outcome: "scheduled", scheduled_at: "2026-12-01T10:01:00Z" },
    { id: "other", user_id: "other", outcome: "scheduled", scheduled_at: start },
  ];
  let writes = 0;
  const client = {
    from(table) {
      let matches = rows;
      let updating = false;
      return {
        select() { return this; },
        eq(key, value) { matches = matches.filter(row => row[key] === value); return this; },
        neq(key, value) { matches = matches.filter(row => row[key] !== value); return this; },
        limit() { return this; },
        match() { return this; },
        maybeSingle() { return { data: table === "applications" || updating ? { id } : matches[0] ?? null }; },
        update() { updating = true; writes++; return this; },
        insert() { writes++; return { error: null }; },
      };
    },
  };
  const { mutateInterview } = load("server/interview-actions", {
    zod: { z }, "next/cache": { revalidatePath() {} },
    "./auth": { getAccountContext: async () => ({ user: { id: "owner" }, client }) },
    "./recovery": { hasRecovery: async () => false },
    "@/features/interviews/validation": validation,
  });
  const schedule = { action: "schedule", applicationId: id, fields };
  assert.deepEqual(await mutateInterview(schedule), { conflict: true });
  assert.equal(writes, 0);
  assert.deepEqual(await mutateInterview({ ...schedule, confirmConflict: true }), {});
  assert.deepEqual(await mutateInterview({ action: "edit", id, version: start, fields }), {});
  assert.equal(writes, 2);
});
