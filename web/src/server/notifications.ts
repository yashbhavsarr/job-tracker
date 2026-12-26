import "server-only";
import { createHash } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { calendar, categories, derive, visible, type Preferences } from "@/features/notifications/engine";
import { requireAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { readPages } from "./read-pages";

const context = cache(async () => {
  const account = await requireAccountContext();
  if (await hasRecovery(account.user)) redirect("/reset-password");
  return account;
});

export const readPreferences = cache(async (): Promise<Preferences | null> => {
  const { user, client } = await context();
  const { data } = await client.from("user_settings").select("reminder_categories, follow_up_days, stale_days")
    .eq("user_id", user.id).single();
  return data && {
    enabled: categories.filter(category => data.reminder_categories.includes(category)),
    followUpDays: data.follow_up_days, staleDays: data.stale_days,
  };
});

function requestId(owner: string, key: string) {
  const hash = createHash("sha256").update(owner + ":" + key).digest("hex");
  return [hash.slice(0, 8), hash.slice(8, 12), "4" + hash.slice(13, 16), "8" + hash.slice(17, 20), hash.slice(20, 32)].join("-");
}

export const readNotifications = cache(async () => {
  const { user, client } = await context();
  let zone = (await cookies()).get("jobtrack-zone")?.value ?? "UTC";
  try { calendar(zone); } catch { zone = "UTC"; }
  const active = ["applied", "screening", "interview"] as const;
  const owner = user.id;
  const [preferences, apps, history, interviews, tasks, states] = await Promise.all([
    readPreferences(),
    readPages(client.from("applications").select("id, role, applied_on, status, companies(name)", { count: "exact" })
      .eq("user_id", owner).in("status", active).order("id")),
    readPages(client.from("application_status_history")
      .select("application_id, event_no, new_status, changed_at, applications!inner(status)", { count: "exact" })
      .eq("user_id", owner).in("applications.status", active).order("application_id").order("event_no")),
    readPages(client.from("interviews")
      .select("id, application_id, round_name, scheduled_on, scheduled_at, outcome, completed_at, reminder_revision", { count: "exact" })
      .eq("user_id", owner).neq("outcome", "cancelled").order("id")),
    readPages(client.from("tasks")
      .select("id, application_id, title, category, due_on, due_at, completed_at, reminder_revision", { count: "exact" })
      .eq("user_id", owner).or("completed_at.is.null,category.eq.follow-up").order("id")),
    readPages(client.from("reminder_state").select("occurrence_key, is_read, dismissed, snoozed_until", { count: "exact" })
      .eq("user_id", owner).order("occurrence_key")),
  ]);
  if (!preferences || !apps || !history || !interviews || !tasks || !states) return null;
  const applications = apps.map(app => ({ ...app, company: app.companies?.name ?? "" }));
  const now = Date.now();
  const items = visible(derive({ applications, history, interviews, tasks }, preferences, now, zone), states, now)
    .map(item => item.applicationId ? { ...item, requestId: requestId(owner, item.key) } : item);
  const positions = applications.map(({ id, role, company }) => ({ id, role, company }));
  return { items, positions, zone, today: calendar(zone).day(now) };
});

export type Notifications = Awaited<ReturnType<typeof readNotifications>>;
