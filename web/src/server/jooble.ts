import "server-only";
import { boundedJson, descriptionText } from "./job-lookup";
import { jooblePosting, jooblePageSize, parseJoobleQuery, type JoobleResult } from "../features/discover/jooble-model";
import type { Job } from "../features/discover/model";

export function joobleKey(value = process.env.JOOBLE_API_KEY) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,256}$/.test(value) ? value : null;
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown) {
  return typeof value === "string" ? descriptionText(value).replace(/\s+/g, " ").slice(0, 120).trim() : "";
}

export function normalizeJooble(value: unknown, page: number): JoobleResult {
  const body = object(value);
  if (!Array.isArray(body.jobs) || !Number.isSafeInteger(body.totalCount) || Number(body.totalCount) < 0)
    return { ok: false, error: "Jooble returned an unexpected response." };
  const jobs: Job[] = [];
  const seen = new Set<string>();
  for (const raw of body.jobs.slice(0, jooblePageSize)) {
    const item = object(raw);
    const posting = jooblePosting(item.link);
    const company = text(item.company), role = text(item.title);
    if (!posting || !company || !role || seen.has(posting.id)) continue;
    seen.add(posting.id);
    const date = typeof item.updated === "string" && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(item.updated)
      ? item.updated.slice(0, 10) : "";
    jobs.push({ ...posting, board: "Jooble:India", origin: "Jooble", company, role,
      location: text(item.location), description: descriptionText(item.snippet),
      ...(date && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
        ? { date, dateKind: "Updated" as const } : {}) });
  }
  return { ok: true, jobs, total: Number(body.totalCount), page };
}

export async function retrieveJooble(input: unknown, key: string, fetcher: typeof fetch = fetch): Promise<JoobleResult> {
  const query = parseJoobleQuery(input);
  if (!query || !joobleKey(key)) return { ok: false, error: "India search is unavailable or the search is invalid." };
  try {
    const response = await fetcher("https://in.jooble.org/api/" + key, {
      method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ ...query, ResultOnPage: jooblePageSize }),
      redirect: "error", credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok || response.redirected) {
      await response.body?.cancel().catch(() => {});
      return { ok: false, error: response.status === 429 ? "The shared Jooble search allowance is exhausted. Try again later."
        : response.status === 403 ? "Jooble search is unavailable. Check with the site administrator."
        : "Jooble could not return search results. Try again later." };
    }
    return normalizeJooble(await boundedJson(response), query.page);
  } catch {
    // Do not log the credential-bearing endpoint or provider error.
    return { ok: false, error: "Could not retrieve Jooble results safely. Try again later." };
  }
}

// Best-effort per-process protection, not a distributed quota or a daily guarantee.
export function createJoobleLimiter() {
  const accounts = new Map<string, number>();
  let expires = 0, requests = 0;
  return (account: string, now = Date.now()) => {
    if (now >= expires) { expires = now + 60000; requests = 0; accounts.clear(); }
    const count = accounts.get(account) ?? 0;
    if (count >= 3 || requests >= 15) return false;
    accounts.set(account, count + 1); requests++;
    return true;
  };
}
