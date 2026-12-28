import type { ApplicationSummary } from "@/types/application";
import type { Column, defaults } from "./filters";

export function matches(item: ApplicationSummary, query: string) {
  const term = query.trim().toLowerCase();
  return [item.company, item.role].some(value => value.toLowerCase().includes(term));
}

export function applicationPage(records: ApplicationSummary[], filters: typeof defaults, sort: Column, descending: boolean, page: number) {
  const results = records.filter(item =>
    matches(item, filters.query) && (!filters.status || item.status === filters.status)
    && (!filters.currency || item.currency === filters.currency)
    && (!filters.source || (item.source || "Unknown") === filters.source)
    && (!filters.mode || item.mode === filters.mode) && (!filters.location || item.location === filters.location)
    && (!filters.from || (item.submittedOn && item.submittedOn >= filters.from))
    && (!filters.to || (item.submittedOn && item.submittedOn <= filters.to))
  ).sort((a, b) => a[sort].localeCompare(b[sort]) * (descending ? -1 : 1));
  const pageSize = 6;
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const current = Math.max(1, Math.min(page, pages));
  const items = results.slice((current - 1) * pageSize, current * pageSize);
  return { count: results.length, pages, current, items };
}
