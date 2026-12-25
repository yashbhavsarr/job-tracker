import "server-only";

import { redirect } from "next/navigation";
import { calculateAnalytics, rangeStart, type Range } from "@/features/analytics/metrics";
import { dateKey } from "@/features/applications/fields";
import { requireAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { statusLabel } from "./applications";
import { readPages } from "./read-pages";

export async function readAnalytics(range: Range) {
  const { client, user } = await requireAccountContext();
  if (await hasRecovery(user)) redirect("/reset-password");
  const today = dateKey(new Date());
  const start = rangeStart(today, range);
  const submissions = client.from("applications").select("id, applied_on, status", { count: "exact" })
    .eq("user_id", user.id).lte("applied_on", today).order("id");
  const history = client.from("application_status_history")
    .select("application_id, new_status, applications!inner(applied_on)", { count: "exact" })
    .eq("user_id", user.id).lte("applications.applied_on", today)
    .order("application_id").order("event_no");
  if (start) {
    submissions.gte("applied_on", start);
    history.gte("applications.applied_on", start);
  }

  const [rows, events] = await Promise.all([readPages(submissions), readPages(history)]);
  if (!rows || !events) return null;
  return calculateAnalytics(
    rows.flatMap(row => row.applied_on ? [{ id: row.id, date: row.applied_on, status: statusLabel(row.status) }] : []),
    events.map(row => ({ applicationId: row.application_id, status: statusLabel(row.new_status) })),
    today,
    range,
  );
}
