import "server-only";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { calculateAnalytics, rangeStart, type Range } from "@/features/analytics/metrics";
import { advanced, productivity } from "@/features/analytics/insights";
import { shift } from "@/features/applications/fields";
import { calendar } from "@/features/notifications/engine";
import { requireAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { statusLabel } from "./applications";
import { readPages } from "./read-pages";

async function context() {
  const account = await requireAccountContext();
  if (await hasRecovery(account.user)) redirect("/reset-password");
  const zone = (await cookies()).get("jobtrack-zone")?.value ?? "UTC";
  let local;
  try { local = calendar(zone); } catch { local = calendar("UTC"); }
  const now = Date.now();
  return { ...account, local, today: local.day(now), now };
}

async function completedTasks(account: Awaited<ReturnType<typeof context>>) {
  const { client, user, local, today } = account;
  const rows = await readPages(client.from("tasks").select("completed_at", { count: "exact" })
    .eq("user_id", user.id).gte("completed_at", new Date(local.midnight(today, -56)).toISOString()).order("id"));
  return rows?.flatMap(row => row.completed_at ? [local.day(Date.parse(row.completed_at))] : []) ?? null;
}

export async function readProductivity(dates: string[], goal: number | null) {
  const account = await context();
  const completed = await completedTasks(account);
  return completed && productivity(dates, completed, account.today, goal);
}

export async function readAnalytics(range: Range, goal: number | null) {
  const account = await context();
  const { client, user, today, local, now } = account;
  const start = rangeStart(today, range);
  const earliest = start ? shift(start, -Number(range)) : null;
  const submissions = client.from("applications")
    .select("id, applied_on, status, source, work_mode, companies(name), resumes(name, version)", { count: "exact" })
    .eq("user_id", user.id).lte("applied_on", today).order("id");
  const history = client.from("application_status_history")
    .select("application_id, event_no, new_status, previous_status, changed_at, applications!inner(applied_on)", { count: "exact" })
    .eq("user_id", user.id).lte("applications.applied_on", today)
    .order("application_id").order("event_no");
  if (earliest) {
    submissions.gte("applied_on", shift(today, -Math.max(56, 2 * Number(range))));
    history.gte("applications.applied_on", earliest);
  }
  const [rows, events, completed, followUps] = await Promise.all([
    readPages(submissions), readPages(history), completedTasks(account),
    readPages(client.from("tasks").select("due_on, due_at", { count: "exact" })
      .eq("user_id", user.id).eq("category", "follow-up").is("completed_at", null).order("id")),
  ]);
  if (!rows || !events || !completed || !followUps) return null;
  const records = rows.flatMap(row => row.applied_on ? [{
    id: row.id, date: row.applied_on, status: statusLabel(row.status), company: row.companies.name,
    source: row.source, mode: row.work_mode === "on_site" ? "On-site" : row.work_mode === "remote" ? "Remote" : "Hybrid",
    resume: row.resumes ? row.resumes.name + " · v" + row.resumes.version : null,
  }] : []);
  const changes = events.map(row => ({
    eventNo: row.event_no, applicationId: row.application_id, status: statusLabel(row.new_status),
    previous: row.previous_status ? statusLabel(row.previous_status) : null,
    at: row.changed_at, day: local.day(Date.parse(row.changed_at)),
  }));
  const overdue = followUps.filter(row => row.due_at ? Date.parse(row.due_at) < now : row.due_on < today).length;
  return {
    ...calculateAnalytics(records, changes, today, range),
    advanced: advanced(records, changes, start, today, overdue),
    productivity: productivity(records.map(row => row.date), completed, today, goal),
  };
}
