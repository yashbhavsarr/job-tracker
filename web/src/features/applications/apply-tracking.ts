import { z } from "zod";
import { modes, type ApplicationSummary, type Status } from "@/types/application";
import { postingIdentity, duplicateMatches } from "./posting-identity";

const shortText = z.string().trim().min(1).max(120).refine(value => !/[\p{Cc}]/u.test(value));
export const prepareTrackingInput = z.strictObject({
  company: shortText, role: shortText, location: z.string().trim().max(120).refine(value => !value.includes("\0")),
  mode: z.enum(modes).optional(), url: z.string().max(2048),
  description: z.string().max(4000).refine(value => !value.includes("\0")),
  requestId: z.uuid(), reviewedIds: z.array(z.uuid()).max(50).default([]),
});
export const confirmSubmissionInput = z.strictObject({
  id: z.uuid(), version: z.iso.datetime({ offset: true }), date: z.iso.date().refine(value => !value.startsWith("0000")), confirmed: z.literal(true),
});
export type TrackingRecord = { id: string; status: Status; updatedAt: string; submittedOn: string | null; url: string };
export type PrepareResult = { record?: TrackingRecord; error?: string; review?: ApplicationSummary[]; blocked?: boolean };
export type SubmissionResult = { record?: TrackingRecord; error?: string };

// Only known provider posting identities can be auto-created; rebuild their
// employer URL without arbitrary query parameters, credentials or redirects.
export function canonicalPosting(value: string) {
  if (!/^https:\/\//i.test(value) || /[\\\p{Cc}\s]/u.test(value)) return null;
  const key = postingIdentity(value);
  if (!key) return null;
  const parts = key.split(":");
  if (parts[0] === "greenhouse") return { key, url: "https://job-boards.greenhouse.io/" + parts[1] + "/jobs/" + parts[2] };
  if (parts[0] === "lever") return { key, url: "https://" + parts[1] + "/" + parts[2] + "/" + parts[3] };
  return null;
}
export function safeApplicationUrl(value: string) {
  if (!/^https?:\/\//i.test(value) || /[\\\p{Cc}\s]/u.test(value)) return "";
  try {
    const url = new URL(value);
    return url.username || url.password || !["http:", "https:"].includes(url.protocol) ? "" : url.href;
  } catch { return ""; }
}

export function exactPostingRecords(key: string, records: ApplicationSummary[]) {
  return records.filter(row => row.postingIdentity === key || postingIdentity(row.url ?? "") === key);
}

export function trackingPlan(fields: { company: string; role: string; url: string }, records: ApplicationSummary[], reviewedIds: string[]) {
  const posting = canonicalPosting(fields.url);
  if (!posting) return { kind: "invalid" as const };
  const exact = exactPostingRecords(posting.key, records);
  if (exact.length === 1) return { kind: "reuse" as const, record: exact[0], posting };
  if (exact.length > 1) return { kind: "ambiguous" as const, records: exact, posting };
  const review = duplicateMatches({ ...fields, url: posting.url }, records).map(match => match.record);
  const reviewed = new Set(reviewedIds);
  if (review.length > 50 || review.some(record => !reviewed.has(record.id))) {
    return { kind: "review" as const, records: review, posting };
  }
  return { kind: "create" as const, posting };
}

// Preserve the original submission date if the user had previously moved the
// application back to Saved. A later status must never be downgraded.
export function submissionPlan(record: TrackingRecord, input: z.infer<typeof confirmSubmissionInput>, today: string) {
  if (input.date > today) return { kind: "invalid-date" as const };
  if (record.status !== "Saved") return { kind: "unchanged" as const };
  if (record.updatedAt !== input.version) return { kind: "stale" as const };
  return { kind: "apply" as const, date: record.submittedOn ?? input.date };
}
