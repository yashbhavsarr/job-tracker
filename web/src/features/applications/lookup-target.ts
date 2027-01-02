export type Target = { provider: "Greenhouse" | "Lever"; endpoint: string; publicUrl: string; board: string; id: string };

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
