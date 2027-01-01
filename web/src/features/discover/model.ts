import type { ApplicationFields, ApplicationSummary } from "@/types/application";
import type { CaptureDraft } from "../applications/quick-capture";
import { postingIdentity } from "../applications/posting-identity";

export type Provider = "Greenhouse" | "Lever" | "Lever EU";
export type Board = { provider: Provider; slug: string; name: string };
export type Job = { id: string; board: string; company: string; role: string; location: string;
  mode?: ApplicationFields["mode"]; url: string; description: string; date?: string; dateKind?: "Updated" | "Posted"; origin?: "Jooble" };
export type Feed = { board: Board; jobs: Job[]; error?: string; limited?: boolean; fetchedAt?: string };
export const maxBoards = 3;
export const maxBookmarks = 300;

export function boardKey(board: Board) { return board.provider + ":" + board.slug; }

export function parseBoard(value: unknown): Board | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { provider, slug, name } = value as Record<string, unknown>;
  if (provider !== "Greenhouse" && provider !== "Lever" && provider !== "Lever EU") return null;
  if (typeof slug !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(slug) ||
    slug.toLowerCase() === "internal") return null;
  if (typeof name !== "string" || !name.trim() || name.length > 120 || /\p{Cc}/u.test(name)) return null;
  return { provider, slug, name: name.trim() };
}

export function parseCatalog(value: unknown): Board[] | null {
  if (!Array.isArray(value) || value.length > maxBoards) return null;
  const result: Board[] = [];
  for (const item of value) {
    const board = parseBoard(item);
    if (!board || result.some(existing => boardKey(existing) === boardKey(board))) return null;
    result.push(board);
  }
  return result;
}

export function boardFromLink(link: string, name: string): Board | null {
  if (link.length > 2048 || /[\s\p{Cc}\\]/u.test(link)) return null;
  const match = /^https:\/\/([^/?#]+)\/([A-Za-z0-9_-]{1,100})\/?(?:\?[^#]*)?(?:#.*)?$/i.exec(link);
  if (!match) return null;
  const host = match[1].toLowerCase();
  const provider = host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io" ? "Greenhouse" :
    host === "jobs.lever.co" ? "Lever" : host === "jobs.eu.lever.co" ? "Lever EU" : null;
  return parseBoard({ provider, slug: match[2], name });
}

export function catalogStorage(raw: string) {
  try {
    const value = JSON.parse(raw);
    const boards = parseCatalog(value.boards) ?? [];
    const bookmarks: string[] = Array.isArray(value.bookmarks) ?
      [...new Set<string>(value.bookmarks.filter((id: unknown): id is string => typeof id === "string" && id.length <= 200))].slice(0, maxBookmarks) : [];
    return { boards, bookmarks };
  } catch { return { boards: [], bookmarks: [] }; }
}

export function boardEndpoint(board: Board, descriptions = false) {
  return board.provider === "Greenhouse" ? "https://boards-api.greenhouse.io/v1/boards/" + board.slug + "/jobs" + (descriptions ? "?content=true" : "") :
    "https://" + (board.provider === "Lever EU" ? "api.eu.lever.co" : "api.lever.co") + "/v0/postings/" + board.slug + "?mode=json&limit=100";
}

export function trackedJob(job: Job, records: ApplicationSummary[]) {
  return records.find(record => record.postingIdentity === job.id) ??
    records.find(record => postingIdentity(record.url ?? "") === job.id);
}

// Match complete search terms in any order, ignoring punctuation and case.
export function searchTerms(value: string) {
  return value.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? [];
}
export function matchesWords(value: string, query: string) {
  const terms = new Set(searchTerms(value));
  return searchTerms(query).every(term => terms.has(term));
}

export function matchesLocation(value: string, query: string) {
  const canonical = (text: string) => searchTerms(text).map(term => term === "ahmadabad" ? "ahmedabad" : term);
  const terms = new Set(canonical(value));
  // These are geographic aliases, not an assumption that remote means worldwide.
  if (terms.has("ahmedabad")) { terms.add("gujarat"); terms.add("india"); }
  if (terms.has("gujarat")) terms.add("india");
  return canonical(query).every(term => terms.has(term));
}

export function filterJobs(feeds: Feed[], filters: { query: string; location: string; mode: string; days: string; bookmarked: boolean; hideTracked: boolean },
  bookmarks: string[], records: ApplicationSummary[], now: number) {
  const seen = new Set<string>();
  const bookmarkIds = new Set(bookmarks);
  const trackedIds = new Set<string>();
  if (filters.hideTracked) for (const record of records) {
    if (record.postingIdentity) trackedIds.add(record.postingIdentity);
    const fromURL = postingIdentity(record.url ?? "");
    if (fromURL) trackedIds.add(fromURL);
  }
  return feeds.flatMap(feed => feed.jobs).filter(job => {
    if (seen.has(job.id)) return false;
    seen.add(job.id);
    if (!matchesWords([job.role, job.company, job.description].join(" "), filters.query) || !matchesLocation(job.location, filters.location)) return false;
    if (filters.mode && (job.mode ?? "Unknown") !== filters.mode) return false;
    if (filters.days) {
      const date = job.date ? Date.parse(job.date) : NaN;
      if (!Number.isFinite(date) || date > now || date < now - Number(filters.days) * 86400000) return false;
    }
    if (filters.bookmarked && !bookmarkIds.has(job.id)) return false;
    return !filters.hideTracked || !trackedIds.has(job.id);
  }).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.role.localeCompare(b.role) || a.id.localeCompare(b.id));
}

export function captureJob(job: Job): CaptureDraft {
  return { company: job.company, role: job.role, location: job.location, url: job.url,
    source: job.origin === "Jooble" ? "Other" : "Company website", description: job.description, ...(job.mode ? { mode: job.mode } : {}) };
}
