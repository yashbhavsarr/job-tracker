import { boardEndpoint, boardKey, himalayasPosting, parseBoard, type Board, type Feed, type Job } from "../features/discover/model";
import { descriptionText } from "./job-lookup";

const maxBytes = 2 * 1024 * 1024;
const maxJobs = 100;
class FeedTooLarge extends Error {}
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
function text(value: unknown, limit = 120) {
  return typeof value === "string" ? value.slice(0, limit * 2).replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim().slice(0, limit) : "";
}
function date(value: unknown) {
  const stamp = typeof value === "number" ? value : typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) ? Date.parse(value) : NaN;
  return Number.isFinite(stamp) && stamp > 0 && stamp < 8640000000000000 ? new Date(stamp).toISOString() : undefined;
}
function mode(value: unknown): Job["mode"] {
  switch (typeof value === "string" ? value.toLowerCase() : "") {
    case "remote": return "Remote";
    case "hybrid": return "Hybrid";
    case "on-site": case "onsite": return "On-site";
    default: return undefined;
  }
}

export function normalizeFeed(board: Board, body: unknown): { jobs: Job[]; limited: boolean } {
  if (board.provider === "Ashby") throw new Error("Link-only board");
  if (board.provider === "Himalayas") {
    const bodyRow = object(body), raw = bodyRow.jobs;
    if (!Array.isArray(raw)) throw new Error("Unexpected feed");
    const jobs: Job[] = [], seen = new Set<string>();
    for (const item of raw.slice(0, 20)) {
      const row = object(item);
      const posting = himalayasPosting(row.guid), apply = himalayasPosting(row.applicationLink);
      const role = text(row.title), company = text(row.companyName);
      const expiresAt = typeof row.expiryDate === "number" ? row.expiryDate * 1000 : 0;
      if (!posting || !apply || posting.id !== apply.id || posting.slug !== board.slug || row.companySlug !== board.slug ||
          !role || !company || seen.has(posting.id) || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) continue;
      seen.add(posting.id);
      const stamp = date(typeof row.pubDate === "number" ? row.pubDate * 1000 : undefined);
      const countries = Array.isArray(row.locationRestrictions) ? row.locationRestrictions.map(value => text(value, 60)).filter(Boolean) : null;
      jobs.push({ id: posting.id, board: boardKey(board), company, role, origin: "Himalayas", mode: "Remote",
        location: countries ? (countries.length ? countries.join(", ").slice(0, 120) : "Worldwide") : "",
        url: row.applicationLink as string, description: descriptionText(row.excerpt || row.description), expiresAt,
        ...(stamp ? { date: stamp, dateKind: "Posted" as const } : {}) });
    }
    return { jobs, limited: raw.length >= 20 || typeof bodyRow.nextCursor === "string" || Number(bodyRow.totalCount) > raw.length };
  }
  const greenhouse = board.provider === "Greenhouse";
  const raw = greenhouse ? object(body).jobs : body;
  if (!Array.isArray(raw)) throw new Error("Unexpected feed");
  const seen = new Set<string>();
  const jobs: Job[] = [];
  for (const item of raw.slice(0, maxJobs)) {
    const row = object(item);
    const rawId = typeof row.id === "string" ? row.id : typeof row.id === "number" && Number.isSafeInteger(row.id) ? String(row.id) : "";
    if (greenhouse ? !/^\d{1,25}$/.test(rawId) : !uuid.test(rawId)) continue;
    const id = greenhouse ? rawId : rawId.toLowerCase();
    const host = greenhouse ? "job-boards.greenhouse.io" : board.provider === "Lever EU" ? "jobs.eu.lever.co" : "jobs.lever.co";
    const key = greenhouse ? "greenhouse:" + board.slug + ":" + id : "lever:" + host + ":" + board.slug + ":" + id;
    const role = text(greenhouse ? row.title : row.text);
    if (!role || seen.has(key)) continue;
    seen.add(key);
    const stamp = date(greenhouse ? row.updated_at : row.createdAt);
    jobs.push({ id: key, board: boardKey(board), company: board.name, role,
      location: text(greenhouse ? object(row.location).name : object(row.categories).location),
      url: "https://" + host + "/" + board.slug + (greenhouse ? "/jobs/" : "/") + id,
      description: greenhouse ? descriptionText(row.content) : typeof row.descriptionPlain === "string" ?
        row.descriptionPlain.slice(0, 4000).replace(/\p{Cc}/gu, ch => ch === "\n" ? "\n" : " ") : descriptionText(row.description),
      ...(mode(greenhouse ? undefined : row.workplaceType) ? { mode: mode(row.workplaceType) } : {}),
      ...(stamp ? {date: stamp, dateKind: greenhouse ? "Updated" as const : "Posted" as const} : {}) });
  }
  return { jobs, limited: raw.length > maxJobs || (!greenhouse && raw.length >= maxJobs) };
}

async function boundedJson(response: Response) {
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new FeedTooLarge();
  }
  if (!response.ok || response.redirected || !response.body ||
    !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Unexpected response");
  }
  const reader = response.body.getReader(), decoder = new TextDecoder("utf-8", { fatal: true });
  let result = "", bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new FeedTooLarge();
      result += decoder.decode(value, { stream: true });
    }
    return JSON.parse(result + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

const himalayasCache = new Map<string, { until: number; feed: Feed }>();
let himalayasWindow = 0, himalayasRequests = 0;
function allowHimalayas(now = Date.now()) {
  if (now >= himalayasWindow) { himalayasWindow = now + 60000; himalayasRequests = 0; }
  if (himalayasRequests >= 5) return false;
  himalayasRequests++;
  return true;
}

export async function retrieveBoard(input: Board, fetcher: typeof fetch = fetch, descriptions = true): Promise<Feed> {
  const board = parseBoard(input);
  if (!board) throw new Error("Invalid board");
  const endpoint = boardEndpoint(board, descriptions);
  if (!endpoint) return { board, jobs: [], error: "Open the Ashby board and capture individual postings." };
  const cached = board.provider === "Himalayas" ? himalayasCache.get(board.slug) : undefined;
  if (cached && cached.until > Date.now()) return { ...cached.feed, board, jobs: cached.feed.jobs.filter(job => (job.expiresAt ?? 0) > Date.now()) };
  if (board.provider === "Himalayas" && !allowHimalayas()) return { board, jobs: [], error: "Remote feed request limit. Try later." };
  const headers: Record<string, string> = { Accept: "application/json" };
  const key = process.env.HIMALAYAS_API_KEY;
  if (board.provider === "Himalayas" && key && /^[!-~]{1,512}$/.test(key)) headers.Authorization = "Bearer " + key;
  try {
    const response = await fetcher(endpoint, {
      method: "GET", headers, redirect: "error",
      cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return { board, jobs: [], error: response.status === 429 ? "Provider rate limit. Try later." :
        response.status === 404 ? "Board not found. Check its public career page URL." : "Provider unavailable. Try later." };
    }
    const feed = { board, ...normalizeFeed(board, await boundedJson(response)), fetchedAt: new Date().toISOString() };
    if (board.provider === "Himalayas") {
      if (himalayasCache.size >= 50) himalayasCache.delete(himalayasCache.keys().next().value!);
      himalayasCache.set(board.slug, { until: Date.now() + 5 * 60000, feed });
    }
    return feed;
  } catch (error) {
    if (error instanceof FeedTooLarge && board.provider === "Greenhouse" && descriptions) return retrieveBoard(board, fetcher, false);
    return { board, jobs: [], error: "Could not load this feed safely. Try another board or refresh later." };
  }
}
