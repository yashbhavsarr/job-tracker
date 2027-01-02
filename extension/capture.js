export const APP_ORIGIN = "https://jobtrack-v2-one.vercel.app";
export const APP_PATH = "/dashboard/applications";
export const APP_URL = APP_ORIGIN + APP_PATH + "?capture=1";
export const CAPTURE_TTL = 10 * 60 * 1000;
const uuid = "[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}";

export function normalizePostingLink(input) {
  if (typeof input !== "string" || input.length > 2048 || /[\s\p{Cc}\\]/u.test(input)) return null;
  const parts = /^https?:\/\/([^/?#]+)(\/[^?#]*)?(\?[^#]*)?(?:#.*)?$/i.exec(input);
  if (!parts) return null;
  const [, authority, path = "", query = ""] = parts;
  const host = authority.toLowerCase();
  let match;
  if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") {
    match = /^\/([A-Za-z0-9_-]{1,100})\/jobs\/([0-9]{1,25})\/?$/.exec(path);
    if (match && match[1].toLowerCase() !== "internal") return {
      url: "https://job-boards.greenhouse.io/" + match[1] + "/jobs/" + match[2], provider: "Greenhouse", metadata: true,
    };
  }
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co" || host === "jobs.ashbyhq.com") {
    const suffix = host === "jobs.ashbyhq.com" ? "" : "(?:/apply)?";
    match = new RegExp("^/([A-Za-z0-9_-]{1,100})/(" + uuid + ")" + suffix + "/?$").exec(path);
    if (match) return { url: "https://" + host + "/" + match[1] + "/" + match[2].toLowerCase(),
      provider: host === "jobs.ashbyhq.com" ? "Ashby" : "Lever", metadata: true };
  }
  if (/^(?:(?:www|[a-z]{2})\.)?linkedin\.com$/.test(host)) {
    match = /^\/jobs\/view\/(?:[A-Za-z0-9_-]+-)?([0-9]{1,25})\/?$/.exec(path);
    if (match) return { url: "https://www.linkedin.com/jobs/view/" + match[1], provider: "LinkedIn", metadata: false };
  }
  if (/^(?:(?:www\.)?indeed\.(?:com|co\.in)|in\.indeed\.com)$/.test(host) && /^\/viewjob\/?$/.test(path)) {
    const keys = [...query.matchAll(/(?:^\?|&)jk=([^&]*)/g)];
    if (keys.length === 1 && /^[a-f0-9]{16}$/i.test(keys[0][1])) return {
      url: "https://" + host + "/viewjob?jk=" + keys[0][1].toLowerCase(), provider: "Indeed", metadata: false,
    };
  }
  if (/^(?:www\.)?naukri\.com$/.test(host) && /^\/job-listings-[A-Za-z0-9_-]{1,1000}\/?$/.test(path)) {
    return { url: "https://www.naukri.com" + path.replace(/\/$/, ""), provider: "Naukri", metadata: false };
  }
  return null;
}

function clean(value, max, multiline = false) {
  if (typeof value !== "string") return "";
  const text = value.slice(0, max * 2).replace(/\r\n?/g, "\n")
    .replace(/[\p{Cc}]/gu, ch => multiline && ch === "\n" ? "\n" : " ");
  return (multiline ? text : text.replace(/\s+/g, " ")).trim().slice(0, max);
}

// Only these fields can leave the extension; no status, salary, credentials or account info.
export function normalizeCapture(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const posting = normalizePostingLink(value.url);
  if (!posting) return null;
  const mode = ["Remote", "Hybrid", "On-site"].includes(value.mode) ? value.mode : "";
  return { url: posting.url, company: clean(value.company, 120), role: clean(value.role, 120),
    location: clean(value.location, 120), mode, description: clean(value.description, 4000, true) };
}

// This function is injected only into a user-invoked public ATS tab. It must be
// self-contained; it does not read cookies, forms, user profile or page body text.
export function readPublicMetadata(expectedUrl) {
  if (location.href !== expectedUrl) return [];
  const results = [];
  const str = (value, max) => typeof value === "string" ? value.slice(0, max) : "";
  let budget = 256000;
  const scripts = document.querySelectorAll('script[type="application/ld+json"]');
  for (const script of Array.from(scripts).slice(0, 12)) {
    const raw = script.textContent ?? "";
    if (raw.length > 64000 || raw.length > budget) continue;
    budget -= raw.length;
    let parsed;
    try { parsed = JSON.parse(raw); } catch { continue; }
    const root = Array.isArray(parsed) ? parsed.slice(0, 30) : [parsed];
    for (const node of root.flatMap(item => Array.isArray(item?.["@graph"]) ? [item, ...item["@graph"].slice(0, 30)] : [item]).slice(0, 60)) {
      const types = Array.isArray(node?.["@type"]) ? node["@type"] : [node?.["@type"]];
      if (!types.some(type => type === "JobPosting" || type === "https://schema.org/JobPosting")) continue;
      const address = (Array.isArray(node.jobLocation) ? node.jobLocation[0] : node.jobLocation)?.address;
      const locationLabel = typeof address === "string" ? str(address, 120) :
        [address?.addressLocality, address?.addressRegion,
          typeof address?.addressCountry === "string" ? address.addressCountry : address?.addressCountry?.name]
          .map(value => str(value, 120)).filter(Boolean).join(", ");
      results.push({ url: str(node.url, 2048), role: str(node.title, 120),
        company: str(node.hiringOrganization?.name, 120), location: str(locationLabel, 120),
        mode: node.jobLocationType === "TELECOMMUTE" ? "Remote" : "",
        description: str(node.description, 24000) });
      if (results.length >= 3) return results;
    }
  }
  return results;
}

function descriptionText(value) {
  if (typeof value !== "string") return "";
  const entities = { amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" ",ndash:"–",mdash:"—" };
  const decode = text => text.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,12});/gi, (original,key) => {
    if (key[0] === "#") {
      const n = key[1].toLowerCase() === "x" ? parseInt(key.slice(2),16) : Number(key.slice(1));
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : " ";
    }
    return Object.hasOwn(entities,key.toLowerCase()) ? entities[key.toLowerCase()] : original;
  });
  let text = value.slice(0, 24000);
  if (!/<[a-z][^<>\n]{0,2048}>/i.test(text)) text = decode(decode(text));
  return clean(decode(text.replace(/<!--[\s\S]*?-->/g," ")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ")
    .replace(/<\s*li\b[^>]*>/gi,"\n• ")
    .replace(/<\/(?:p|div|li|h[1-6]|ul|ol)\s*>|<br\s*\/?>/gi,"\n")
    .replace(/<[^<>\n]{0,2048}>/g," ")),4000,true);
}

export function chooseMetadata(posting, candidates) {
  if (!posting?.metadata || !Array.isArray(candidates)) return normalizeCapture({ url: posting?.url });
  // A mismatched structured URL is not trusted. Without a URL, accept only
  // one unambiguous JobPosting object from an already validated detail page.
  const matching = candidates.filter(candidate => candidate?.role &&
    candidate.url && normalizePostingLink(candidate.url)?.url === posting.url);
  const selected = matching.length === 1 ? matching[0] :
    matching.length === 0 && candidates.length === 1 && !candidates[0]?.url ? candidates[0] : null;
  return normalizeCapture({ ...selected, url: posting.url, description: descriptionText(selected?.description) });
}

export function isCapturePage(input) {
  try {
    const url = new URL(input);
    return url.origin === APP_ORIGIN && url.pathname === APP_PATH;
  } catch { return false; }
}
