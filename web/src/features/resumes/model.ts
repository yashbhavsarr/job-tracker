import { z } from "zod";
import type { ResumeAnalytics } from "./analytics";

export const maxBytes = 5 * 1024 * 1024;
export const bucket = "resumes";
export const resumeName = z.string().trim().min(1).max(120).refine(value => !/[\p{Cc}\p{Cf}]/u.test(value));
export const resumeId = z.uuid();
export const version = z.iso.datetime({ offset: true });

export type ResumeChoice = { id: string; name: string; version: number; isDefault: boolean };

export type Resume = ResumeChoice & ResumeAnalytics & {
  uploadedAt: string;
  updatedAt: string;
  bytes: number | null;
  deleting: boolean;
};

export function initialResume(choices: ResumeChoice[], existing?: { linkedResume?: { id: string } }) {
  return existing ? existing.linkedResume?.id ?? "" : choices.find(item => item.isDefault)?.id ?? "";
}

export function resumeChange(selected: string, previous?: string) {
  return selected === (previous ?? "") ? undefined : selected || null;
}

export function ownedPath(path: string, owner: string) {
  return path.startsWith(owner + "/") &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf$/.test(path.slice(owner.length + 1));
}

export function formatSize(bytes: number) {
  return bytes >= 1048576 ? (bytes / 1048576).toFixed(2) + " MB" : (bytes / 1024).toFixed(1) + " KB";
}

export function validPdf(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > maxBytes) return false;
  const text = new TextDecoder("latin1").decode(bytes);
  if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(text) || !/\d+\s+\d+\s+obj\b/.test(text)) return false;
  const trailer = /startxref\s+(\d+)\s+%%EOF[\x00\t\n\f\r ]*$/.exec(text.slice(-1024));
  if (!trailer) return false;
  const offset = Number(trailer[1]);
  const section = text.slice(offset, offset + 4096);
  return /^xref\s+\d+\s+\d+/.test(section) ||
    (/^\d+\s+\d+\s+obj\b/.test(section) && /\/Type\s*\/XRef\b/.test(section));
}
