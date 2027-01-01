"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { dbMode, dbStatus, readApplication } from "./applications";
import { dateKey } from "@/features/applications/fields";
import { applicationChange, type ApplicationChange, type MutationResult } from "@/features/applications/validation";
import type { SessionClient } from "@/lib/supabase/session";

export async function loadApplication(id: string, includeHistory: boolean) {
  if (!z.uuid().safeParse(id).success) return null;
  return readApplication(id, includeHistory === true);
}

async function writeChange(client: SessionClient, userId: string, change: ApplicationChange) {
  const today = dateKey(new Date());
  if (change.action === "save") {
    const fields = change.fields;
    if (fields.date > today) return { error: "Choose a date no later than today." };
    const args = {
      p_id: change.id, p_version: change.version, p_request_id: change.requestId,
      p_company: fields.company, p_role: fields.role, p_status: dbStatus[fields.status],
      p_work_mode: dbMode[fields.mode], p_date: fields.date,
      p_location: fields.location || undefined, p_url: fields.url || undefined,
      p_description: fields.description || undefined, p_notes: fields.notes || undefined,
      p_salary_min: fields.salaryMin ? Number(fields.salaryMin) : undefined,
      p_salary_max: fields.salaryMax ? Number(fields.salaryMax) : undefined,
      p_follow_up: fields.followUp || undefined, p_interview: fields.interviewDate || undefined,
    };
    const links = {
      p_change_recruiter: change.recruiterId !== undefined, p_recruiter_id: change.recruiterId ?? undefined,
      p_resume_id: change.resumeId ?? undefined,
    };
    const { error } = fields.source !== undefined || fields.currency === "INR"
      ? await client.rpc(fields.currency === "INR" ? "save_application_inr" : "save_application_with_source", {
        ...args, ...links, p_source: fields.source || undefined, p_change_resume: change.resumeId !== undefined,
      })
      : change.resumeId !== undefined
      ? await client.rpc("save_application_with_resume", { ...args, ...links })
      : change.recruiterId !== undefined
      ? await client.rpc("save_application_with_recruiter", { ...args, p_recruiter_id: links.p_recruiter_id })
      : await client.rpc("save_application", args);
    if (error) throw error;
    return {};
  }

  const owner = { user_id: userId, id: change.id };
  if (change.action === "delete") {
    const result = await client.from("applications").delete()
      .match({ ...owner, updated_at: change.version }).select("id").maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw { code: "40001" };
    return {};
  }

  const { data: current, error } = await client.from("applications")
    .select("status, applied_on, saved_on, updated_at").match(owner).maybeSingle();
  if (error) throw error;
  if (!current) throw { code: "40001" };
  const status = dbStatus[change.status];
  if (current.status === status) return {};
  if (current.updated_at !== change.version) throw { code: "40001" };
  const result = await client.from("applications").update({
    status,
    applied_on: current.applied_on ?? (status === "saved" ? null : today),
    saved_on: current.saved_on ?? (status === "saved" ? today : null),
  }).match({ ...owner, updated_at: change.version }).select("id").maybeSingle();
  if (result.error) throw result.error;
  if (!result.data) throw { code: "40001" };
  return {};
}

export async function mutateApplication(input: ApplicationChange): Promise<MutationResult> {
  const parsed = applicationChange.safeParse(input);
  if (!parsed.success) return { error: "Check the application details, dates, URL and salary range." };
  const context = await getAccountContext();
  if (!context || await hasRecovery(context.user)) return { error: "Please log in again." };
  try {
    const result = await writeChange(context.client, context.user.id, parsed.data);
    revalidatePath("/dashboard", "layout");
    return result;
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    if (code === "40001") {
      revalidatePath("/dashboard", "layout");
      return { error: "This application changed or is unavailable. Reopen it before trying again." };
    }
    if (code === "23505" && error && typeof error === "object" && "message" in error &&
      typeof error.message === "string" && error.message.includes("applications_owner_posting_key")) {
      revalidatePath("/dashboard", "layout");
      return { error: "This posting is already tracked. Open the existing application and update its status instead." };
    }
    if (code === "23505") return { error: "An interview is already booked for this round and date. No changes were saved." };
    if (code === "23503" && parsed.data.action === "save" && parsed.data.resumeId) {
      return { error: "Check the selected résumé and recruiter. Only available versions and matching contacts can be linked." };
    }
    if (code === "23503") return { error: "Choose a recruiter from this company. To change a linked company, unlink the recruiter first." };
    if (code === "21000") return { error: "Multiple follow-ups or interviews were found. No changes were saved." };
    if (code === "PGRST202") return { error: "Application saving requires the latest database migration." };
    if (code === "42501") return { error: "You no longer have access. Please log in again." };
    if (code === "22023" || code === "23514") return { error: "Check the application date and field values." };
    return { error: "Could not confirm the change. Check your connection and retry." };
  }
}
