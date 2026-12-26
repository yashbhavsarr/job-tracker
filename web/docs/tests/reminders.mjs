import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load-ts.mjs";

const { derive, visible, defaults, calendar } = load("features/notifications/engine");
const now = Date.parse("2026-03-08T05:30:00Z");
const app = { id: "a", role: "Designer", company: "Example", status: "applied", applied_on: "2026-03-01" };
const event = { application_id: "a", event_no: 1, changed_at: "2026-03-01T17:00:00Z", new_status: "applied" };
const task = { id: "t", title: "Call", application_id: "a", category: "general", due_on: "2026-03-07", reminder_revision: 0 };
const round = { id: "i", application_id: "a", round_name: "Screen", outcome: "scheduled", scheduled_on: "2026-03-09", reminder_revision: 0 };
const base = { applications: [app], history: [event], interviews: [], tasks: [] };
const run = (sources = {}, prefs = {}, time = now) =>
  derive({ ...base, ...sources }, { ...defaults, ...prefs }, time, "America/New_York");
const kinds = (...args) => run(...args).map(item => item.category);

test("recorded status, thresholds, disabled categories and stable keys", () => {
  assert.deepEqual(kinds({}, {}, now - 3600000), []);
  assert.deepEqual(kinds(), ["follow-up"]);
  assert.deepEqual(kinds({}, { followUpDays: 8 }), []);
  assert.deepEqual(kinds({}, { enabled: [] }), []);
  assert.deepEqual(kinds({ history: [] }), []);
  assert.deepEqual(kinds({ applications: [{ ...app, status: "withdrawn" }] }), []);
  const stale = run({}, {}, now + 7 * 86400000);
  assert.deepEqual(stale.map(item => item.category), ["stale"]);
  assert.equal(stale[0].key, run()[0].key);
  const responded = { ...event, new_status: "screening", event_no: 2 };
  assert.deepEqual(kinds({ history: [event, responded, { ...event, event_no: 3 }] }), []);
  assert.deepEqual(kinds({ applications: [{ ...app, status: "screening" }], history: [responded] }, { staleDays: 7 }), ["stale"]);
});

test("local dates, DST, timed deadlines and 24-hour preparation window", () => {
  const zone = calendar("America/New_York");
  assert.equal(new Date(zone.midnight("2026-03-08", 1)).toISOString(), "2026-03-09T04:00:00.000Z");
  assert.deepEqual(kinds({ tasks: [task, task] }), ["overdue", "follow-up"]);
  assert.deepEqual(kinds({ tasks: [{ ...task, due_on: "2026-03-08" }] }), ["follow-up"]);
  assert.deepEqual(kinds({ tasks: [{ ...task, due_at: new Date(now - 1).toISOString() }] }), ["overdue", "follow-up"]);
  assert.deepEqual(kinds({ tasks: [{ ...task, completed_at: new Date(now).toISOString() }] }), ["follow-up"]);
  assert.deepEqual(kinds({ interviews: [round, round] }), ["preparation"]);
  assert.deepEqual(kinds({ interviews: [{ ...round, scheduled_at: new Date(now + 86400000).toISOString() }] }), ["preparation"]);
  assert.deepEqual(kinds({ interviews: [{ ...round, scheduled_at: new Date(now + 86400001).toISOString() }] }), []);
  assert.deepEqual(kinds({ interviews: [{ ...round, outcome: "cancelled" }] }), ["follow-up"]);
});

test("completed rounds, subsequent progress and pending follow-up suppression", () => {
  const done = { ...round, outcome: "completed", completed_at: "2026-03-05T12:00:00Z" };
  assert.deepEqual(kinds({ interviews: [done] }, {}, now - 3600000), []);
  assert.deepEqual(kinds({ interviews: [done] }), ["post-interview"]);
  assert.deepEqual(kinds({ interviews: [done], history: [event, { ...event, event_no: 2, changed_at: "2026-03-06T00:00:00Z" }] }), []);
  const pending = { ...task, category: "follow-up", due_on: "2026-03-10" };
  assert.deepEqual(kinds({ tasks: [pending] }), []);
  assert.deepEqual(kinds({ tasks: [pending], interviews: [done] }), []);
  assert.deepEqual(kinds({ tasks: [{ ...pending, completed_at: "2026-03-07T12:00:00Z" }], interviews: [done] }), []);
});

test("read, snooze expiry, dismissal and new deadline occurrences", () => {
  const reminders = run({ tasks: [task] }, { enabled: ["overdue"] });
  const state = { occurrence_key: reminders[0].key, is_read: true, snoozed_until: new Date(now + 1).toISOString() };
  assert.deepEqual(visible(reminders, [state], now), []);
  assert.equal(visible(reminders, [state], now + 1)[0].read, true);
  const dismissed = { ...state, dismissed: true };
  assert.deepEqual(visible(reminders, [dismissed], now + 1), []);
  const reopened = run({ tasks: [{ ...task, reminder_revision: 1 }] }, { enabled: ["overdue"] });
  assert.equal(visible(reopened, [dismissed], now + 1)[0].read, false);
});
