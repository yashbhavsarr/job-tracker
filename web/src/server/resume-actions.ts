"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { bucket, maxBytes, ownedPath, resumeId, resumeName, validPdf, version } from "@/features/resumes/model";
import { readResumeChoices } from "./resumes";
import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";

async function session() {
  const context = await getAccountContext();
  return context && !(await hasRecovery(context.user)) ? context : null;
}

type Result = { error?: string };

const denied = { error: "Please sign in again." };
const failed = { error: "Could not save the résumé. Please try again." };

export async function prepareUpload(name: string, size: number) {
  const context = await session();
  if (!context) return denied;
  if (!resumeName.safeParse(name).success || !Number.isInteger(size) || size < 1 || size > maxBytes) {
    return { error: "Enter a name and choose a PDF up to 5 MB." };
  }
  return { path: context.user.id + "/" + randomUUID() + ".pdf" };
}

export async function finishUpload(path: string, name: string, discard = false): Promise<Result> {
  const context = await session();
  if (!context) return denied;
  const { client, user } = context;
  if (typeof path !== "string" || !ownedPath(path, user.id)) return failed;
  const storage = client.storage.from(bucket);
  const parsed = resumeName.safeParse(name);
  let failure = failed;
  try {
    if (!discard && parsed.success) {
      const file = await storage.download(path);
      if (file.error) throw file.error;
      if (file.data.type !== "application/pdf" || file.data.size > maxBytes ||
        !validPdf(new Uint8Array(await file.data.arrayBuffer()))) {
        failure = { error: "Choose a valid PDF up to 5 MB." };
      } else {
        for (let attempt = 0; attempt < 3; attempt++) {
          const latest = await client.from("resumes").select("version").eq("user_id", user.id)
            .eq("name", parsed.data).order("version", { ascending: false }).limit(1).maybeSingle();
          if (latest.error) throw latest.error;
          const result = await client.from("resumes").insert({
            user_id: user.id, name: parsed.data, storage_path: path, size_bytes: file.data.size,
            version: (latest.data?.version ?? 0) + 1,
          });
          if (!result.error) {
            revalidatePath("/dashboard/resumes");
            return {};
          }
          if (result.error.code !== "23505") throw result.error;
        }
      }
    }
  } catch {
    // A lost response can mean the metadata already committed.
  }
  const existing = await client.from("resumes").select("id").match({ user_id: user.id, storage_path: path }).maybeSingle();
  if (existing.data) {
    revalidatePath("/dashboard/resumes");
    return {};
  }
  if (existing.error || (await storage.remove([path])).error) {
    return { error: "Could not verify cleanup. Check the library before retrying." };
  }
  revalidatePath("/dashboard/resumes");
  return failure;
}

export async function renameResume(id: string, updatedAt: string, name: string): Promise<Result> {
  const context = await session();
  if (!context) return denied;
  const parsed = resumeName.safeParse(name);
  if (!parsed.success || !resumeId.safeParse(id).success || !version.safeParse(updatedAt).success) return failed;
  const result = await context.client.from("resumes").update({ name: parsed.data })
    .match({ user_id: context.user.id, id, updated_at: updatedAt, deleting: false }).select("id").maybeSingle();
  if (result.error?.code === "23505") return { error: "This name and version already exist." };
  revalidatePath("/dashboard/resumes");
  return result.data ? {} : { error: "This résumé changed or is unavailable. Try again." };
}

export async function deleteResume(id: string, updatedAt: string): Promise<Result> {
  const context = await session();
  if (!context) return denied;
  if (!resumeId.safeParse(id).success || !version.safeParse(updatedAt).success) return failed;
  const { user, client } = context;
  const owner = { user_id: user.id, id };
  const result = await client.from("resumes").update({ deleting: true, is_default: false })
    .match({ ...owner, updated_at: updatedAt }).select("storage_path").maybeSingle();
  revalidatePath("/dashboard/resumes");
  if (result.error?.code === "23503") return { error: "This résumé is linked to an application." };
  if (!result.data || !ownedPath(result.data.storage_path, user.id)) return { error: "This résumé changed or is unavailable." };
  const removed = await client.storage.from(bucket).remove([result.data.storage_path]);
  if (!removed.error) {
    const deleted = await client.from("resumes").delete().match({ ...owner, deleting: true }).select("id").maybeSingle();
    if (deleted.data) return {};
  }
  return { error: "Deletion is incomplete. Retry from the library." };
}

export async function loadResumeChoices() {
  const context = await session();
  return context ? readResumeChoices(context.client, context.user.id) : null;
}

export async function setDefaultResume(id: string, enabled: boolean): Promise<Result> {
  const context = await session();
  if (!context) return denied;
  if (!resumeId.safeParse(id).success || typeof enabled !== "boolean") return failed;
  const { error } = await context.client.rpc("set_default_resume", { p_id: id, p_enabled: enabled });
  revalidatePath("/dashboard", "layout");
  return error ? { error: "The default could not be changed. Check the library and retry." } : {};
}

/** Authorize an explicit, browser-local text extraction of an existing PDF. */
export async function resumeExtractionLink(id: string): Promise<{ url?: string; error?: string }> {
  const context = await session();
  if (!context) return denied;
  if (!resumeId.safeParse(id).success) return { error: "Résumé unavailable." };
  const { client, user } = context;
  const { data, error } = await client.from("resumes").select("storage_path, size_bytes")
    .match({ id, user_id: user.id, deleting: false }).maybeSingle();
  if (error || !data || !ownedPath(data.storage_path, user.id) || typeof data.size_bytes !== "number" ||
    !Number.isSafeInteger(data.size_bytes) || data.size_bytes < 1 || data.size_bytes > maxBytes) return { error: "Résumé unavailable or too large. Choose a PDF up to 5 MB." };
  const signed = await client.storage.from(bucket).createSignedUrl(data.storage_path, 60);
  if (signed.error || !signed.data?.signedUrl) return { error: "Could not retrieve the résumé. Try again." };
  return { url: signed.data.signedUrl };
}
