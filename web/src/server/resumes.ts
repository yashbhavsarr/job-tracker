import "server-only";

import { redirect } from "next/navigation";
import { byResume } from "@/features/resumes/analytics";
import { dateKey } from "@/features/applications/fields";
import { statusLabel } from "./applications";
import { bucket, type Resume, type ResumeChoice } from "@/features/resumes/model";
import { requireAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { readPages } from "./read-pages";
import type { SessionClient } from "@/lib/supabase/session";

async function storageBytes(client: SessionClient, owner: string) {
  let total = 0;
  let offset = 0;
  for (;;) {
    const { data, error } = await client.storage.from(bucket).list(owner, {
      limit: 100, offset, sortBy: { column: "name", order: "asc" },
    });
    if (error) return null;
    if (!data.length) return total;
    for (const file of data) {
      const size = file.metadata?.size;
      if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0) return null;
      total += size;
    }
    offset += data.length;
  }
}

export async function readResumeChoices(client: SessionClient, owner: string): Promise<ResumeChoice[] | null> {
  const rows = await readPages(client.from("resumes").select("id, name, version, is_default", { count: "exact" })
    .eq("user_id", owner).eq("deleting", false).order("id"));
  return rows?.map(row => ({ id: row.id, name: row.name, version: row.version, isDefault: row.is_default })) ?? null;
}

export async function readLibrary() {
  const { user, client } = await requireAccountContext();
  if (await hasRecovery(user)) redirect("/reset-password");
  const [rows, links, events, used] = await Promise.all([
    readPages(client.from("resumes").select("id, name, version, size_bytes, uploaded_at, updated_at, deleting, is_default", { count: "exact" })
      .eq("user_id", user.id).order("id")),
    readPages(client.from("applications").select("id, resume_id, role, status, applied_on, companies(name)", { count: "exact" })
      .eq("user_id", user.id).not("resume_id", "is", null).order("id")),
    readPages(client.from("application_status_history")
      .select("application_id, new_status, applications!inner(resume_id)", { count: "exact" })
      .eq("user_id", user.id).not("applications.resume_id", "is", null).order("application_id").order("event_no")),
    storageBytes(client, user.id),
  ]);
  if (!rows || !links || !events || links.some(row => !row.companies)) return null;
  const analytics = byResume(
    links.flatMap(row => row.resume_id ? [{
      id: row.id, resumeId: row.resume_id, role: row.role, company: row.companies.name,
      appliedOn: row.applied_on, status: statusLabel(row.status),
    }] : []),
    events.map(row => ({ applicationId: row.application_id, status: statusLabel(row.new_status) })),
    dateKey(new Date()),
  );
  const records: Resume[] = rows.map(row => ({
    id: row.id, name: row.name, version: row.version, bytes: row.size_bytes, uploadedAt: row.uploaded_at,
    updatedAt: row.updated_at, isDefault: row.is_default, ...analytics(row.id), deleting: row.deleting,
  }));
  return { records, used };
}
