"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { interviewChange, type InterviewChange, type InterviewResult } from "@/features/interviews/validation";
import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { readInterview } from "./interviews";

export async function loadInterview(id: string) {
  return z.uuid().safeParse(id).success ? readInterview(id) : null;
}

export async function mutateInterview(input: InterviewChange): Promise<InterviewResult> {
  const parsed = interviewChange.safeParse(input);
  if (!parsed.success) return { error: "Check the round, date, time and meeting link." };
  const context = await getAccountContext();
  if (!context || await hasRecovery(context.user)) return { error: "Please log in again." };
  const { user, client } = context;
  const change = parsed.data;
  const owner = { user_id: user.id };

  try {
    if (change.action === "schedule" || change.action === "edit") {
      const { fields } = change;
      if (fields.at && !change.confirmConflict && !(change.action === "edit" && change.outcome === "cancelled")) {
        const sameTime = client.from("interviews").select("id").eq("user_id", user.id)
          .eq("scheduled_at", fields.at).neq("outcome", "cancelled");
        if (change.action === "edit") sameTime.neq("id", change.id);
        const conflict = await sameTime.limit(1).maybeSingle();
        if (conflict.error) throw conflict.error;
        if (conflict.data) return { conflict: true };
      }
      const values = {
        round_name: fields.round, scheduled_on: fields.date, scheduled_at: fields.at,
        location: fields.location || null, meeting_url: fields.url || null, notes: fields.notes || null,
      };
      if (change.action === "schedule") {
        const application = await client.from("applications").select("id")
          .match({ ...owner, id: change.applicationId }).maybeSingle();
        if (application.error) throw application.error;
        if (!application.data) return { error: "This application is unavailable." };
        const result = await client.from("interviews").insert({ ...values, ...owner, application_id: application.data.id });
        if (result.error) throw result.error;
      } else {
        const result = await client.from("interviews")
          .update({ ...values, ...(change.outcome ? { outcome: change.outcome } : {}) })
          .match({ ...owner, id: change.id, updated_at: change.version }).select("id").maybeSingle();
        if (result.error) throw result.error;
        if (!result.data) throw { code: "40001" };
      }
    } else {
      const query = change.action === "cancel"
        ? client.from("interviews").update({ outcome: "cancelled" }).eq("outcome", "scheduled")
        : client.from("interviews").delete();
      const result = await query.match({ ...owner, id: change.id, updated_at: change.version }).select("id").maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) throw { code: "40001" };
    }
    revalidatePath("/dashboard", "layout");
    return {};
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    if (code === "23505") return { error: "This round is already booked for that date and time." };
    if (code === "40001" || code === "23503") {
      revalidatePath("/dashboard", "layout");
      return { error: "The interview or application changed. Reopen it and try again." };
    }
    if (code === "42501") return { error: "You no longer have access. Please log in again." };
    return { error: "Could not confirm the change. Check your interviews before retrying." };
  }
}
