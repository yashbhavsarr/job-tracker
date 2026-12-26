"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { taskChange, type TaskChange } from "@/features/tasks/validation";
import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";

async function session() {
  const account = await getAccountContext();
  return account && !(await hasRecovery(account.user)) ? account : null;
}

export async function loadTaskDescription(id: string, version: string) {
  const account = await session();
  if (!account || !z.uuid().safeParse(id).success || !z.iso.datetime({ offset: true }).safeParse(version).success) return null;
  const { data, error } = await account.client.from("tasks").select("description")
    .match({ user_id: account.user.id, id, updated_at: version }).maybeSingle();
  return error || !data ? null : data.description ?? "";
}

export async function mutateTask(input: TaskChange): Promise<{ error?: string }> {
  const parsed = taskChange.safeParse(input);
  if (!parsed.success) return { error: "Check the task title, date, time and application." };
  const account = await session();
  if (!account) return { error: "Please log in again." };
  const { client, user } = account;
  const change = parsed.data;
  const owner = { user_id: user.id };
  try {
    if (change.action === "create" || change.action === "edit") {
      const fields = change.fields;
      const values = {
        title: fields.title, description: fields.description || null, application_id: fields.applicationId,
        category: fields.category, priority: fields.priority === "medium" ? "normal" : fields.priority,
        due_on: fields.date, due_at: fields.at,
      };
      if (change.action === "create") {
        const result = await client.from("tasks").insert({ ...owner, ...values, create_request_id: change.requestId });
        if (result.error) {
          if (result.error.code !== "23505") throw result.error;
          const existing = await client.from("tasks").select("id").match({ ...owner, create_request_id: change.requestId }).maybeSingle();
          if (!existing.data) throw result.error;
        }
      } else {
        const result = await client.from("tasks").update(values)
          .match({ ...owner, id: change.id, updated_at: change.version }).select("id").maybeSingle();
        if (result.error) throw result.error;
        if (!result.data) throw { code: "40001" };
      }
    } else {
      const table = client.from("tasks");
      const query = change.action === "delete" ? table.delete()
        : change.action === "postpone" ? table.update({ due_on: change.date, due_at: change.at }).is("completed_at", null)
        : change.action === "complete" ? table.update({ completed_at: new Date().toISOString() }).is("completed_at", null)
        : table.update({ completed_at: null }).not("completed_at", "is", null);
      const result = await query.match({ ...owner, id: change.id, updated_at: change.version }).select("id").maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) throw { code: "40001" };
    }
    revalidatePath("/dashboard", "layout");
    return {};
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    if (code === "40001") {
      revalidatePath("/dashboard", "layout");
      return { error: "This task changed or is unavailable. Reopen it and try again." };
    }
    if (code === "23503") return { error: "Choose an available application from your workspace." };
    if (code === "23505") return { error: "This application already has a pending managed follow-up." };
    if (code === "23514") return { error: "Managed follow-ups can only be rescheduled or completed here." };
    return { error: "Could not confirm the change. Check your tasks before retrying." };
  }
}
