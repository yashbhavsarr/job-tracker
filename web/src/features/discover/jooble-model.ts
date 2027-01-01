import type { Job } from "./model";

export const jooblePageSize = 20;
export const joobleMaxPage = 5;

export type JoobleQuery = { keywords: string; location: string; page: number };
export type JoobleResult = { ok: true; jobs: Job[]; total: number; page: number } | { ok: false; error: string };

export function parseJoobleQuery(value: unknown): JoobleQuery | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { keywords, location, page } = value as Record<string, unknown>;
  if (typeof keywords !== "string" || typeof location !== "string" ||
      typeof page !== "number" || !Number.isInteger(page) || page < 1 || page > joobleMaxPage) return null;
  const clean = (text: string) => text.trim().replace(/\s+/g, " ");
  if (/[\p{Cc}]/u.test(keywords + location) || keywords.length > 120 || location.length > 120 ||
      !clean(keywords) || !clean(location)) return null;
  return { keywords: clean(keywords), location: clean(location), page };
}

// Only individual Jooble listing links; never fetch these URLs on the server.
export function jooblePosting(value: unknown) {
  if (typeof value !== "string" || value.length > 2048 ||
      !/^https:\/\/(?:in\.)?jooble\.org\/jdp\/-?\d{1,25}(?:[?#]|$)/i.test(value) ||
      /[\p{Cc}\\]/u.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !["in.jooble.org", "jooble.org"].includes(url.hostname) ||
        !/^\/jdp\/-?\d{1,25}$/.test(url.pathname)) return null;
    return { id: "jooble:" + url.pathname.slice(5), url: url.href };
  } catch { return null; }
}
