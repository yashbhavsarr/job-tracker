import type { CaptureDraft } from "@/features/applications/quick-capture";

const maxBytes = 512 * 1024;
const timeoutMs = 6000;
const fallback = "You can still paste the posting text or save the link manually.";

export type LookupResult =
  | { ok: true; fields: CaptureDraft; provider: "Greenhouse" | "Lever"; companyIsBoardName: boolean }
  | { ok: false; error: string };

type Target = { provider: "Greenhouse" | "Lever"; endpoint: string; publicUrl: string; board: string; id: string };

// Never fetch the input URL. Match raw, strictly bounded board paths and construct
// a new HTTPS endpoint on one of three fixed public API hosts.
export function planLookup(input: unknown): Target | null {
  if (typeof input !== "string" || input.length > 2048) return null;
  const url = input.trim();
  if (/[\s\p{Cc}\\]/u.test(url)) return null;
  const parts = /^https?:\/\/([^/?#]+)(\/[^?#]*)?(?:\?[^#]*)?(?:#.*)?$/i.exec(url);
  if (!parts) return null;
  const [, authority, path = ""] = parts;
  const host = authority.toLowerCase();
  if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") {
    const match = /^\/([A-Za-z0-9_-]{1,100})\/jobs\/([0-9]{1,25})\/?$/.exec(path);
    if (!match || match[1].toLowerCase() === "internal") return null;
    const [, board, id] = match;
    return { provider: "Greenhouse", board, id,
      endpoint: "https://boards-api.greenhouse.io/v1/boards/" + board + "/jobs/" + id,
      publicUrl: "https://" + host + "/" + board + "/jobs/" + id };
  }
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") {
    const match = /^\/([A-Za-z0-9_-]{1,100})\/([a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12})(?:\/apply)?\/?$/.exec(path);
    if (!match) return null;
    const [, board, rawId] = match;
    const id = rawId.toLowerCase();
    const api = host === "jobs.eu.lever.co" ? "api.eu.lever.co" : "api.lever.co";
    return { provider: "Lever", board, id,
      endpoint: "https://" + api + "/v0/postings/" + board + "/" + id + "?mode=json",
      publicUrl: "https://" + host + "/" + board + "/" + id };
  }
  return null;
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function shortText(value: unknown) {
  if (typeof value !== "string") return "";
  const text = value.replace(/[\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim();
  return text.length <= 120 ? text : "";
}

const namedEntities: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", hellip: "…",
};
function decodeEntities(value: string) {
  return value.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,12});/gi, (original, key: string) => {
    if (key.startsWith("#")) {
      const number = key[1].toLowerCase() === "x" ? Number.parseInt(key.slice(2), 16) : Number(key.slice(1));
      return number > 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff)
        ? String.fromCodePoint(number) : " ";
    }
    return Object.hasOwn(namedEntities, key.toLowerCase()) ? namedEntities[key.toLowerCase()] : original;
  });
}

function cleanDescription(value: string) {
  return value.replace(/\r\n?/g, "\n")
    .replace(/[\p{Cc}]/gu, character => character === "\n" || character === "\t" ? character : " ")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 4000);
}

// Conversion for display as plain text, not an HTML sanitizer. No markup is rendered.
export function descriptionText(html: unknown) {
  if (typeof html !== "string") return "";
  let text = html.slice(0, 48000);
  if (!/<[a-z][^<>\n]{0,2048}>/i.test(text)) text = decodeEntities(decodeEntities(text));
  text = text.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<\s*li\b[^>]*>/gi, "\n• ")
    .replace(/<\/(?:p|div|li|h[1-6]|tr|ul|ol)\s*>|<br\s*\/?>/gi, "\n")
    .replace(/<[^<>\n]{0,2048}>/g, " ");
  return cleanDescription(decodeEntities(text));
}

function workMode(value: unknown): CaptureDraft["mode"] {
  if (typeof value !== "string") return undefined;
  switch (value.toLowerCase().trim()) {
    case "remote": return "Remote";
    case "hybrid": return "Hybrid";
    case "on-site": case "onsite": case "on site": return "On-site";
    default: return undefined;
  }
}

function toDraft(target: Target, body: unknown): LookupResult {
  const data = object(body);
  const isGreenhouse = target.provider === "Greenhouse";
  const id = typeof data.id === "number" && Number.isSafeInteger(data.id) ? String(data.id) :
    typeof data.id === "string" ? data.id : "";
  const role = shortText(isGreenhouse ? data.title : data.text);
  if ((isGreenhouse ? id !== target.id : id.toLowerCase() !== target.id) || !role) {
    return { ok: false, error: "The provider returned an unexpected posting. " + fallback };
  }
  // Lever's public payload does not guarantee a display company name.
  const companyName = isGreenhouse ? shortText(data.company_name) : "";
  const location = shortText(isGreenhouse ? object(data.location).name : object(data.categories).location);
  let description = isGreenhouse ? descriptionText(data.content) :
    typeof data.descriptionPlain === "string" ? cleanDescription(data.descriptionPlain) : descriptionText(data.description);
  if (!isGreenhouse) {
    const lists = Array.isArray(data.lists) ? data.lists.slice(0, 20).map(value => {
      const list = object(value);
      return [shortText(list.text), descriptionText(list.content)].filter(Boolean).join("\n");
    }) : [];
    const additional = typeof data.additionalPlain === "string" ? cleanDescription(data.additionalPlain) : descriptionText(data.additional);
    description = cleanDescription([description, ...lists, additional].filter(Boolean).join("\n\n"));
  }
  const mode = !isGreenhouse ? workMode(data.workplaceType) : undefined;
  return { ok: true, provider: target.provider, companyIsBoardName: !companyName,
    fields: { company: companyName || target.board, role, location, description, url: target.publicUrl,
      source: "Company website", ...(mode ? { mode } : {}) } };
}

export async function boundedJson(response: Response): Promise<unknown> {
  const declared = Number(response.headers.get("content-length"));
  if (declared > maxBytes || !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? "") || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Unexpected response");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "", size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("Response too large");
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function retrievePosting(input: unknown, fetcher: typeof fetch = fetch): Promise<LookupResult> {
  const target = planLookup(input);
  if (!target) return { ok: false, error: "Automatic lookup supports individual Greenhouse and Lever postings only. " + fallback };
  try {
    const response = await fetcher(target.endpoint, {
      method: "GET", headers: { Accept: "application/json" }, redirect: "error",
      cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok || response.redirected) {
      await response.body?.cancel().catch(() => {});
      return { ok: false, error: response.status === 404 || response.status === 410
        ? "This posting is no longer available. " + fallback
        : response.status === 429 ? "The provider is limiting requests. Try again later. " + fallback
        : "The provider could not return this posting. " + fallback };
    }
    return toDraft(target, await boundedJson(response));
  } catch {
    return { ok: false, error: "Could not retrieve the posting safely. " + fallback };
  }
}

// Best-effort process-local quota. A new serverless instance has a separate window.
export function createLookupLimiter() {
  const accounts = new Map<string, { count: number; expires: number }>();
  let total = 0, expires = 0;
  return (account: string, now = Date.now()) => {
    if (now >= expires) {
      total = 0; expires = now + 60000;
    }
    for (const [id, value] of accounts) if (value.expires <= now) accounts.delete(id);
    const previous = accounts.get(account);
    if (total >= 60 || (previous?.count ?? 0) >= 5 || (!previous && accounts.size >= 500)) return false;
    accounts.set(account, { count: (previous?.count ?? 0) + 1, expires: previous?.expires ?? now + 60000 });
    total++;
    return true;
  };
}
