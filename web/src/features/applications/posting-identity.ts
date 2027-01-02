import type { ApplicationFields, ApplicationSummary } from "@/types/application";

// Match explicit provider posting IDs only. Generic careers pages are not unique jobs.
// Keep the raw URL grammar and IDs aligned with the database trigger.
export function postingIdentity(value: string): string | null {
  if (value.length > 2048 || /[\s\p{Cc}]/u.test(value)) return null;
  const parts = /^https?:\/\/([^/?#]+)(\/[^?#]*)?(\?[^#]*)?(?:#.*)?$/i.exec(value);
  if (!parts) return null;
  const [, authority, path = "", query = ""] = parts;
  const host = authority.toLowerCase();
  if (/^(?:(?:www|[a-z]{2})\.)?linkedin\.com$/.test(host)) {
    const match = /^\/jobs\/view\/(?:[A-Za-z0-9_-]+-)?([0-9]{1,25})\/?$/.exec(path);
    if (match) return "linkedin:" + match[1];
  }
  if (/^(?:(?:www\.)?indeed\.(?:com|co\.in)|in\.indeed\.com)$/.test(host) && /^\/viewjob\/?$/.test(path)) {
    const keys = [...query.matchAll(/(?:^\?|&)jk=([^&]*)/g)];
    if (keys.length === 1 && /^[a-f0-9]{16}$/i.test(keys[0][1])) return "indeed:" + keys[0][1].toLowerCase();
  }
  if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") {
    const match = /^\/([A-Za-z0-9_-]{1,100})\/jobs\/([0-9]{1,25})\/?$/.exec(path);
    if (match) return "greenhouse:" + match[1] + ":" + match[2];
  }
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") {
    const match = /^\/([A-Za-z0-9_-]{1,100})\/([a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12})\/?$/.exec(path);
    if (match) return "lever:" + host + ":" + match[1] + ":" + match[2].toLowerCase();
  }
  if (/^https:\/\//i.test(value)) {
    if (host === "in.jooble.org" || host === "jooble.org") {
      const match = /^\/jdp\/(-?\d{1,25})$/.exec(path);
      if (match) return "jooble:" + match[1];
    }
    if (host === "himalayas.app") {
      const match = /^\/companies\/([a-z0-9-]{1,100})\/jobs\/([a-z0-9-]{1,150})(?:\/apply)?\/?$/.exec(path);
      if (match && match[1].length + match[2].length <= 189) return "himalayas:" + match[1] + ":" + match[2];
    }
    if (host === "jobs.ashbyhq.com") {
      const match = /^\/([A-Za-z0-9_-]{1,100})\/([a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12})(?:\/application)?\/?$/.exec(path);
      if (match) return "ashby:" + match[1] + ":" + match[2].toLowerCase();
    }
  }
  return null;
}

function normalized(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function comparableUrl(value: string) {
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return "";
    url.hash = "";
    return url.href;
  } catch { return ""; }
}

export function duplicateMatches(fields: Pick<ApplicationFields, "company" | "role" | "url">,
  records: ApplicationSummary[], currentId?: string) {
  const key = postingIdentity(fields.url);
  const url = comparableUrl(fields.url);
  const company = normalized(fields.company);
  const role = normalized(fields.role);
  return records.flatMap(record => {
    if (record.id === currentId) return [];
    const registered = !!key && record.postingIdentity === key;
    const samePosting = !!key && postingIdentity(record.url ?? "") === key;
    const sameUrl = !!url && comparableUrl(record.url ?? "") === url;
    const sameRole = !!company && !!role && normalized(record.company) === company && normalized(record.role) === role;
    if (!registered && !samePosting && !sameUrl && !sameRole) return [];
    return [{ record, blocked: registered, reason: registered || samePosting ? "Same posting ID" : sameUrl ? "Same posting link" : "Same company and role" }];
  }).sort((a, b) => Number(b.blocked) - Number(a.blocked) || a.record.id.localeCompare(b.record.id));
}
