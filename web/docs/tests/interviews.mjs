import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { load } from "./load-ts.mjs";

const model = load("features/interviews/model", { "../applications/fields": load("features/applications/fields") });
const validation = load("features/interviews/validation", { zod: { z }, "./model": model });
const id = "898eb5f5-be56-4f57-93b0-e2f87061a540";
const version = "2026-01-01T12:00:00.123456+00:00";
const fields = { round: "Technical", date: "2026-03-08", at: null, location: "", url: "", notes: "" };
const schedule = { action: "schedule", applicationId: id, fields };

test("date-only values stay local and timed values round-trip across daylight-saving changes", () => {
  const original = process.env.TZ;
  try {
    process.env.TZ = "America/New_York";
    assert.equal(model.toInstant("2026-03-08", "02:30"), null);
    assert.equal(model.toInstant("2026-03-08", "03:30"), "2026-03-08T07:30:00.000Z");
    assert.deepEqual(model.localSchedule({ at: "2026-01-01T01:30:00Z" }), { date: "2025-12-31", time: "20:30" });
    assert.deepEqual(model.localSchedule(fields), { date: "2026-03-08", time: "" });
    process.env.TZ = "Asia/Kolkata";
    assert.equal(model.toInstant("2026-03-08", "03:30"), "2026-03-07T22:00:00.000Z");
    assert.deepEqual(model.localSchedule(fields), { date: "2026-03-08", time: "" });
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test("periods distinguish cancelled, completed, date-only and timed rounds", () => {
  const now = new Date("2026-03-08T12:00:00").getTime();
  assert.equal(model.period({ ...fields, outcome: "scheduled" }, now), "Upcoming");
  assert.equal(model.period({ ...fields, outcome: "cancelled" }, now), "Cancelled");
  assert.equal(model.period({ ...fields, outcome: "passed" }, now), "Past");
  assert.equal(model.period({ ...fields, at: new Date(now - 1).toISOString(), outcome: "scheduled" }, now), "Past");
  assert.equal(model.formatOf({ location: "Office", url: "https://example.org" }), "Online or in person");
});

test("validation rejects forged ownership, ambiguous schedules, unsafe links and the reserved round", () => {
  const valid = input => validation.interviewChange.safeParse(input).success;
  assert.ok(valid(schedule));
  assert.ok(valid({ action: "edit", id, version, fields: { ...fields, date: null, at: version } }));
  assert.ok(!valid({ ...schedule, user_id: "other" }));
  for (const invalid of [
    { ...fields, date: null }, { ...fields, at: version }, { ...fields, url: "javascript:alert(1)" },
    { ...fields, round: model.applicationRound }, { ...fields, date: "2026-02-29" },
  ]) assert.ok(!valid({ ...schedule, fields: invalid }));
});

test("mutations check session, recovery, ownership and version without changing application status", async () => {
  const writes = [];
  let recovery = true;
  let owned = false;
  let duplicate = false;
  const client = {
    from(table) {
      let filters = {};
      return {
        select() { return this; },
        match(values) { filters = values; return this; },
        eq(key, value) { filters[key] = value; return this; },
        maybeSingle() {
          assert.equal(filters.user_id, "owner");
          if (table === "interviews") assert.equal(filters.updated_at, version);
          return { data: owned ? { id } : null };
        },
        insert(data) {
          assert.equal(table, "interviews");
          assert.equal(data.user_id, "owner");
          writes.push(data);
          return { error: duplicate ? { code: "23505" } : null };
        },
        update(data) {
          assert.equal(table, "interviews");
          writes.push(data);
          return this;
        },
      };
    },
  };
  const { mutateInterview } = load("server/interview-actions", {
    zod: { z }, "next/cache": { revalidatePath() {} },
    "./auth": { getAccountContext: async () => ({ client, user: { id: "owner" } }) },
    "./recovery": { hasRecovery: async () => recovery },
    "@/features/interviews/validation": validation,
  });
  assert.ok((await mutateInterview(schedule)).error);
  recovery = false;
  assert.ok((await mutateInterview(schedule)).error);
  assert.equal(writes.length, 0);
  owned = true;
  assert.deepEqual(await mutateInterview(schedule), {});
  assert.equal(writes[0].application_id, id);
  duplicate = true;
  assert.match((await mutateInterview(schedule)).error, /already booked/);
  assert.deepEqual(await mutateInterview({ action: "edit", id, version, fields }), {});
  assert.equal("outcome" in writes[2], false);
  assert.deepEqual(await mutateInterview({ action: "cancel", id, version }), {});
  assert.deepEqual(writes[3], { outcome: "cancelled" });
});
