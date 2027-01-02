"use server";

import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { createLookupLimiter } from "./job-lookup";
import { retrieveBoard } from "./job-discovery";
import { parseCatalog, type Feed } from "../features/discover/model";

const allowRefresh = createLookupLimiter();
const cache = new Map<string, { expires: number; feed: Feed }>();

export async function discoverJobs(input: unknown, useCache = false): Promise<{ feeds: Feed[]; error?: string }> {
  const context = await getAccountContext();
  if (!context || await hasRecovery(context.user)) return { feeds: [], error: "Please log in again." };
  const catalog = parseCatalog(input);
  if (!catalog?.length) return { feeds: [], error: "Add up to eight valid public employer boards." };
  if (!allowRefresh(context.user.id)) return { feeds: [], error: "Too many refreshes. Try again in a minute." };
  const boards = catalog.filter(board => board.provider !== "Ashby");
  const feeds: Feed[] = [];
  for (let i = 0; i < boards.length; i += 3) {
    feeds.push(...await Promise.all(boards.slice(i, i + 3).map(async board => {
      const key = JSON.stringify([context.user.id, board]);
      const cached = cache.get(key);
      if (useCache === true && cached && cached.expires > Date.now()) return { ...cached.feed, cached: true };
      const feed = await retrieveBoard(board);
      if (!feed.error) {
        if (cache.size >= 64) cache.delete(cache.keys().next().value!);
        cache.set(key, { expires: Date.now() + 300_000, feed });
      }
      return feed;
    })));
  }
  return { feeds };
}
