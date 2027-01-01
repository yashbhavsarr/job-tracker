import type { ApplicationFields } from "@/types/application";

export const captureLimit = 12000;
export type CaptureDraft = Partial<Pick<ApplicationFields, "company" | "role" | "location" | "mode" | "url" | "source" | "description">>;

const fields = {
  company: /^(?:company(?: name)?|employer|organisation|organization)\s*:/i,
  role: /^(?:job title|job role|position|role|title)\s*:/i,
  location: /^(?:job location|location)\s*:/i,
  mode: /^(?:work mode|workplace type|work arrangement)\s*:/i,
  url: /^(?:job url|posting url|job link|url)\s*:/i,
};

function value(lines: string[], label: RegExp) {
  const matches = lines.filter(line => label.test(line));
  if (matches.length !== 1) return "";
  return matches[0].replace(label, "").trim();
}

function short(value: string) {
  return value.length <= 120 ? value : "";
}

export function postingUrl(input: string) {
  const trimmed = input.trim();
  if (!/^https?:\/\//i.test(trimmed) || trimmed.length > 2048 || /[\s\p{Cc}]/u.test(trimmed)) return "";
  try {
    const url = new URL(trimmed);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return "";
    return url.href.length <= 2048 ? url.href : "";
  } catch {
    return "";
  }
}

export function captureSource(url: string): ApplicationFields["source"] {
  if (!url) return undefined;
  try {
    const host = new URL(url).hostname.toLowerCase();
    const matches = (domain: string) => host === domain || host.endsWith("." + domain);
    if (matches("linkedin.com")) return "LinkedIn";
    if (matches("naukri.com")) return "Naukri";
    if (matches("indeed.com") || matches("indeed.co.in")) return "Indeed";
    if (matches("greenhouse.io") || matches("lever.co") || matches("ashbyhq.com")) return "Company website";
  } catch {
    // Unknown sources are intentionally not guessed.
  }
  return undefined;
}

export function parseJobCapture(input: string, explicitUrl = ""): CaptureDraft {
  const text = input.slice(0, captureLimit).replace(/\r\n?/g, "\n")
    .replace(/[\p{Cc}]/gu, character => character === "\n" ? "\n" : " ").trim();
  const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
  const onlyUrl = lines.length === 1 ? postingUrl(lines[0]) : "";
  const url = postingUrl(explicitUrl) || postingUrl(value(lines, fields.url)) || onlyUrl;
  const result: CaptureDraft = {};
  const company = short(value(lines, fields.company));
  const role = short(value(lines, fields.role));
  const location = short(value(lines, fields.location));
  const mode = value(lines, fields.mode).toLowerCase();
  if (company) result.company = company;
  if (role) result.role = role;
  if (location) result.location = location;
  if (mode === "remote") result.mode = "Remote";
  if (mode === "hybrid") result.mode = "Hybrid";
  if (["on-site", "onsite", "on site", "in office"].includes(mode)) result.mode = "On-site";
  if (url) {
    result.url = url;
    const source = captureSource(url);
    result.source = source ?? "";
  }
  if (text && !onlyUrl) result.description = text.slice(0, 4000);
  return result;
}
