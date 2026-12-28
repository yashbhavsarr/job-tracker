"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { applicationFields } from "@/features/applications/validation";
import { readPages } from "./read-pages";
import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import type { Tables } from "@/types/database";

const { company, role, location, mode, source, description, salaryMin, salaryMax } = applicationFields.shape;
const template = z.strictObject({ name: z.string().trim().min(1).max(80), company, role, location, mode, source, description, salaryMin, salaryMax })
  .refine(data => !data.salaryMax || Number(data.salaryMin) <= Number(data.salaryMax));
const identity = { id: z.uuid(), version: z.iso.datetime({ offset: true }) };
const change = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), fields: template }),
  z.strictObject({ action: z.literal("edit"), ...identity, fields: template }),
  z.strictObject({ action: z.literal("delete"), ...identity }),
]);
export type TemplateChange = z.infer<typeof change>;
export type Template = Tables<"application_templates">;

async function context() {
  const account = await getAccountContext();
  return account && !(await hasRecovery(account.user)) ? account : null;
}

export async function loadTemplates() {
  const account = await context();
  if (!account) return null;
  return readPages(account.client.from("application_templates").select("*", { count: "exact" })
    .eq("user_id", account.user.id).order("name").order("id"));
}

export async function saveTemplate(input: TemplateChange) {
  const parsed = change.safeParse(input);
  if (!parsed.success) return "Check the template name, company, role and details.";
  const account = await context();
  if (!account) return "Please log in again.";
  const table = account.client.from("application_templates");
  const item = parsed.data;
  const match = item.action === "create" ? {} : { user_id: account.user.id, id: item.id, updated_at: item.version };
  const query = item.action === "delete" ? table.delete().match(match) : (() => {
    const { mode, source, salaryMin, salaryMax, ...details } = item.fields;
    const values = { ...details, salary_min_inr: salaryMin ? Number(salaryMin) : null,
      salary_max_inr: salaryMax ? Number(salaryMax) : null, work_mode: mode, source: source || null };
    return item.action === "create" ? table.insert(values) : table.update(values).match(match);
  })();
  const { data, error } = await query.select("id").maybeSingle();
  if (error?.code === "23505") return "Choose a unique template name.";
  if (error) return "Could not save this template. Try again.";
  if (!data) return "The template changed. Reopen it and try again.";
  revalidatePath("/dashboard", "layout");
}
