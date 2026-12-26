import "server-only";

import { redirect } from "next/navigation";
import type { SessionClient } from "@/lib/supabase/session";
import { categories, priorities, type Task, type Position } from "@/features/tasks/model";
import { monthBounds } from "@/features/interviews/calendar-dates";
import { requireAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { readPages } from "./read-pages";

async function context() {
  const account = await requireAccountContext();
  if (await hasRecovery(account.user)) redirect("/reset-password");
  return account;
}

export async function readTasks(client: SessionClient, owner: string, options: {
  applicationId?: string; month?: string; pending?: boolean;
} = {}) {
  const query = client.from("tasks")
    .select("id, title, category, priority, application_id, due_on, due_at, completed_at, updated_at", { count: "exact" })
    .eq("user_id", owner).order("id");
  if (options.applicationId) query.eq("application_id", options.applicationId);
  if (options.pending) query.is("completed_at", null);
  if (options.month) {
    const { start, end, from, until } = monthBounds(options.month);
    query.or(`and(due_at.is.null,due_on.gte.${start},due_on.lt.${end}),and(due_at.gte.${from},due_at.lt.${until})`);
  }
  const rows = await readPages(query);
  if (!rows) return null;
  return rows.map((row): Task => ({
    id: row.id, title: row.title, applicationId: row.application_id,
    category: categories.find(value => value === row.category) ?? "general",
    priority: priorities.find(value => value === row.priority) ?? "medium",
    date: row.due_on, at: row.due_at, completedAt: row.completed_at, updatedAt: row.updated_at,
  }));
}

export async function readTaskWorkspace() {
  const { client, user } = await context();
  const [tasks, rows] = await Promise.all([
    readTasks(client, user.id),
    readPages(client.from("applications").select("id, role, companies(name)", { count: "exact" })
      .eq("user_id", user.id).order("id")),
  ]);
  if (!tasks || !rows || rows.some(row => !row.companies)) return null;
  const positions: Position[] = rows.map(row => ({ id: row.id, role: row.role, company: row.companies.name }));
  return { tasks, positions };
}

export async function readDashboardTasks(month?: string) {
  const { client, user } = await context();
  return readTasks(client, user.id, month ? { month } : { pending: true });
}
