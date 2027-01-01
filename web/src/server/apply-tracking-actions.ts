"use server";

import { revalidatePath } from "next/cache";
import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { dbMode, readApplications, statusLabel } from "./applications";
import { dateKey } from "@/features/applications/fields";
import { canonicalPosting, confirmSubmissionInput, exactPostingRecords, prepareTrackingInput, safeApplicationUrl, submissionPlan, trackingPlan,
  type PrepareResult, type SubmissionResult, type TrackingRecord } from "@/features/applications/apply-tracking";
import type { SessionClient } from "@/lib/supabase/session";

async function session() {
  const context = await getAccountContext();
  return context && !(await hasRecovery(context.user)) ? context : null;
}

async function ownedRecord(client: SessionClient, owner: string, id: string): Promise<TrackingRecord | null> {
  const { data, error } = await client.from("applications")
    .select("id, status, updated_at, applied_on, posting_url").match({ user_id: owner, id }).maybeSingle();
  if (error || !data) return null;
  return { id: data.id, status: statusLabel(data.status), updatedAt: data.updated_at,
    submittedOn: data.applied_on, url: safeApplicationUrl(data.posting_url ?? "") };
}

const unavailable = { error: "Application unavailable or changed. Refresh your applications and try again." };
const denied = { error: "Please sign in again." };

export async function prepareTrackedApplication(input: unknown): Promise<PrepareResult> {
  const parsed = prepareTrackingInput.safeParse(input);
  if (!parsed.success) return { error: "Check the posting details and work mode." };
  const context = await session();
  if (!context) return denied;
  const { client, user } = context;
  const fields = parsed.data;
  try {
    // Re-read all owner-scoped summaries on the server to include legacy
    // records without a persisted posting identity and concurrent changes.
    const data = await readApplications();
    if (!data) return unavailable;
    const plan = trackingPlan(fields, data.records, fields.reviewedIds);
    if (plan.kind === "invalid") return { error: "Use an original Greenhouse or Lever posting." };
    if (plan.kind === "ambiguous") return { review: plan.records.slice(0, 50), blocked: true,
      error: "Multiple applications already use this posting. Open the appropriate existing record instead." };
    if (plan.kind === "review") return { review: plan.records.slice(0, 50), blocked: plan.records.length > 50,
      error: plan.records.length > 50 ? "Too many potential duplicates. Review your applications first." : "Review possible duplicates before creating a separate application." };
    if (plan.kind === "reuse") {
      const record = await ownedRecord(client, user.id, plan.record.id);
      if (!record || canonicalPosting(record.url.replace(/^http:/i, "https:"))?.key !== plan.posting.key) return unavailable;
      return { record };
    }
    if (!fields.mode) return { error: "Choose the work mode; it was not supplied by the employer." };
    const { data: id, error } = await client.rpc("save_application_with_source", {
      p_company: fields.company, p_role: fields.role, p_status: "saved", p_date: dateKey(new Date()),
      p_work_mode: dbMode[fields.mode], p_location: fields.location || undefined, p_url: plan.posting.url,
      p_description: fields.description || undefined, p_source: "Company website", p_request_id: fields.requestId,
    });
    if (error) {
      // A concurrent click in another tab may win the partial unique index.
      // Re-read instead of creating a second record or overwriting the winner.
      if (error.code === "23505") {
        const current = await readApplications();
        const exact = current ? exactPostingRecords(plan.posting.key, current.records) : [];
        if (exact.length === 1) {
          const record = await ownedRecord(client, user.id, exact[0].id);
          if (record && canonicalPosting(record.url.replace(/^http:/i, "https:"))?.key === plan.posting.key) return { record };
        }
      }
      return { error: "Could not save the posting. Refresh your applications before retrying." };
    }
    if (!id) return unavailable;
    const record = await ownedRecord(client, user.id, id);
    // A repeated request ID must not accidentally link a different posting.
    if (!record || canonicalPosting(record.url)?.key !== plan.posting.key) return unavailable;
    revalidatePath("/dashboard", "layout");
    return { record };
  } catch { return { error: "Could not confirm the save. Retry this posting or check Applications." }; }
}

export async function confirmApplicationSubmission(input: unknown): Promise<SubmissionResult> {
  const parsed = confirmSubmissionInput.safeParse(input);
  if (!parsed.success) return { error: "Confirm that you submitted the application and choose a valid date." };
  const context = await session();
  if (!context) return denied;
  const { client, user } = context;
  const change = parsed.data;
  try {
    const record = await ownedRecord(client, user.id, change.id);
    if (!record) return unavailable;
    const plan = submissionPlan(record, change, dateKey(new Date()));
    if (plan.kind === "invalid-date") return { error: "Choose a submission date no later than today." };
    if (plan.kind === "stale") return unavailable;
    if (plan.kind === "unchanged") return { record };
    // Only the status and original application date change. The application's
    // existing status-history and touch triggers handle the transition.
    const result = await client.from("applications")
      .update({ status: "applied", applied_on: plan.date })
      .match({ user_id: user.id, id: record.id, status: "saved", updated_at: change.version })
      .select("id").maybeSingle();
    if (result.error || !result.data) return unavailable;
    const updated = await ownedRecord(client, user.id, record.id);
    revalidatePath("/dashboard", "layout");
    return updated ? { record: updated } : unavailable;
  } catch { return { error: "Could not confirm the change. Reopen the application before retrying." }; }
}
