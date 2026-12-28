"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recruiterChange, type RecruiterChange } from "@/features/recruiters/validation";
import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { readRecruiterChoices, readRecruiterNotes } from "./recruiters";

export async function loadRecruiterChoices() {
  return readRecruiterChoices();
}

export async function loadRecruiterNotes(id: string, version: string) {
  if (!z.uuid().safeParse(id).success || !z.iso.datetime({ offset: true }).safeParse(version).success) return null;
  return readRecruiterNotes(id, version);
}

export async function mutateRecruiter(input: RecruiterChange) {
  const parsed = recruiterChange.safeParse(input);
  if (!parsed.success) return { error: "Check the recruiter’s name, contact details and company." };
  const context = await getAccountContext();
  if (!context || await hasRecovery(context.user)) return { error: "Please log in again." };
  const { client, user } = context;
  const change = parsed.data;

  try {
    if (change.action === "create") {
      const { fields } = change;
      const result = await client.rpc("create_recruiter", {
        p_company: change.company, p_name: fields.name, p_request_id: change.requestId,
        p_email: fields.email || undefined, p_phone: fields.phone || undefined,
        p_designation: fields.designation || undefined, p_linkedin_url: fields.linkedin || undefined,
        p_notes: fields.notes || undefined,
      });
      if (result.error) throw result.error;
    } else {
      const query = change.action === "delete" ? client.from("recruiters").delete()
        : client.from("recruiters").update({
          name: change.fields.name, email: change.fields.email || null, phone: change.fields.phone || null,
          notes: change.fields.notes || null, designation: change.fields.designation || null,
          linkedin_url: change.fields.linkedin || null,
        });
      const result = await query.match({ user_id: user.id, id: change.id, updated_at: change.version })
        .select("id, updated_at").maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) {
        revalidatePath("/dashboard", "layout");
        return { error: "Contact changed or is unavailable. Reopen it and try again." };
      }
      revalidatePath("/dashboard", "layout");
      return { updatedAt: result.data.updated_at };
    }
    revalidatePath("/dashboard", "layout");
    return {};
  } catch {
    return { error: "Could not confirm the change. Check the directory before retrying." };
  }
}
