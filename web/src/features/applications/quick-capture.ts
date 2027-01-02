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

// Look only at the short header a user copied. Body text often mentions other
// roles, offices and modes that have nothing to do with this opening.
function inferHeader(lines: string[]): CaptureDraft {
  const header: string[] = [];
  for (const line of lines.slice(0, 10)) {
    if (/^(?:about (?:the job|us)|job description|role description|responsibilities|requirements|qualifications|benefits)\b/i.test(line) || line.length > 240) break;
    if (/^(?:apply|easy apply|save|share|full.time|part.time|promoted by|reposted|show more options)\b/i.test(line)) continue;
    header.push(line);
  }
  const result: CaptureDraft = {};
  const modes = new Set<ApplicationFields["mode"]>();
  for (const line of header) {
    for (const part of line.split(/[·•|()]/).map(value => value.trim().toLowerCase())) {
      if (part === "hybrid") modes.add("Hybrid");
      if (part === "remote") modes.add("Remote");
      if (/^(?:on[ -]?site|in office)$/.test(part)) modes.add("On-site");
    }
  }
  if (modes.size === 1) result.mode = [...modes][0];

  const title = /\b(?:developer|engineer|analyst|manager|designer|specialist|intern|trainee|consultant|architect|administrator|associate|coordinator|executive|scientist|accountant|recruiter|writer|lead|tester|technician|assistant)\b/i;
  const plausible = (s: string) => s.length <= 120 && /\p{L}/u.test(s) &&
    !/[:!?@•·|]|\.$|^(?:remote|hybrid|on[ -]?site|we|our|hiring|looking|join|seeking|you)\b/i.test(s);
  const [first = "", second = "", third = ""] = header;
  const combined = first.split(/\s+(?:at|@)\s+/i);
  let place = "";
  if (combined.length === 2 && title.test(combined[0]) && combined.every(plausible)) {
    [result.role, result.company] = combined;
    place = second;
  } else if (plausible(first) && plausible(second) && title.test(first) !== title.test(second)) {
    [result.role, result.company] = title.test(first) ? [first, second] : [second, first];
    place = third;
  }
  const location = place.split(/[·•|]/)[0].replace(/\s*\((?:remote|hybrid|on[ -]?site)\)$/i, "").trim();
  if (plausible(location) && !title.test(location) && /^[\p{L} .,'’-]+$/u.test(location) &&
    (location.includes(",") || /[·•|]/.test(place) || /^(?:india|ahmedabad|pune|mumbai|bengaluru|bangalore|delhi|hyderabad|chennai|noida|gurugram|gurgaon|kolkata)$/i.test(location))) {
    result.location = location;
  }
  return result;
}

export function parseJobCapture(input: string, explicitUrl = ""): CaptureDraft {
  const text = input.slice(0, captureLimit).replace(/\r\n?/g, "\n")
    .replace(/[\p{Cc}]/gu, character => character === "\n" ? "\n" : " ").trim();
  const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
  const onlyUrl = lines.length === 1 ? postingUrl(lines[0]) : "";
  const url = postingUrl(explicitUrl) || postingUrl(value(lines, fields.url)) || onlyUrl;
  const result: CaptureDraft = {};
  const inferred = inferHeader(lines);
  for (const key of ["company", "role", "location", "mode"] as const) {
    if (inferred[key] && !lines.some(line => fields[key].test(line))) {
      Object.assign(result, { [key]: inferred[key] });
    }
  }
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
