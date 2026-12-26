"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { calendar, categories, type Preferences } from "@/features/notifications/engine";
import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { readNotifications } from "./notifications";

const options = z.object({
  enabled: z.array(z.enum(categories)).max(5).refine(values => new Set(values).size === values.length),
  followUpDays: z.number().int().min(1).max(30),
  staleDays: z.number().int().min(1).max(90),
});
const interaction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("all") }),
  z.object({ action: z.enum(["read", "unread", "dismiss"]), key: z.string().max(200) }),
  z.object({ action: z.literal("snooze"), key: z.string().max(200), days: z.union([z.literal(1), z.literal(3), z.literal(7)]) }),
]);
export type Interaction = z.infer<typeof interaction>;

export async function savePreferences(input: Preferences) {
  const parsed = options.safeParse(input);
  if (!parsed.success) return "Check the categories and day limits.";
  const account = await getAccountContext();
  if (!account || await hasRecovery(account.user)) return "Please log in again.";
  const { enabled, followUpDays, staleDays } = parsed.data;
  const { error } = await account.client.from("user_settings")
    .update({ reminder_categories: enabled, follow_up_days: followUpDays, stale_days: staleDays })
    .eq("user_id", account.user.id).select("user_id").single();
  if (error) return "Could not save reminder preferences.";
  revalidatePath("/dashboard", "layout");
}

export async function updateNotification(input: Interaction) {
  const parsed = interaction.safeParse(input);
  if (!parsed.success) return "Invalid notification action.";
  const account = await getAccountContext();
  if (!account || await hasRecovery(account.user)) return "Please log in again.";
  const data = await readNotifications();
  if (!data) return "Could not load notifications.";
  const change = parsed.data;
  const keys = change.action === "all" ? data.items.filter(item => !item.read).map(item => item.key)
    : data.items.filter(item => item.key === change.key).map(item => item.key);
  if (!keys.length && change.action !== "all") {
    revalidatePath("/dashboard", "layout");
    return "This reminder is no longer available.";
  }
  const patch = change.action === "dismiss" ? { dismissed: true }
    : change.action === "snooze" ? { snoozed_until: new Date(calendar(data.zone).midnight(data.today, change.days)).toISOString() }
    : { is_read: change.action !== "unread" };
  if (keys.length) {
    const rows = keys.map(occurrence_key => ({ user_id: account.user.id, occurrence_key, ...patch }));
    const { error } = await account.client.from("reminder_state")
      .upsert(rows, { onConflict: "user_id,occurrence_key", defaultToNull: false });
    if (error) return "Could not save notification changes. Try again.";
  }
  revalidatePath("/dashboard", "layout");
}
