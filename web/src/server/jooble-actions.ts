"use server";

import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { createJoobleLimiter, joobleKey, retrieveJooble } from "./jooble";
import { parseJoobleQuery, type JoobleResult } from "../features/discover/jooble-model";

const allow = createJoobleLimiter();
const cache = new Map<string, { expires: number; result: Extract<JoobleResult, { ok: true }> }>();

export async function searchJooble(input: unknown): Promise<JoobleResult> {
  const context = await getAccountContext();
  if (!context || await hasRecovery(context.user)) return { ok: false, error: "Please log in again." };
  const query = parseJoobleQuery(input);
  if (!query) return { ok: false, error: "Enter a job keyword and location." };
  const key = joobleKey();
  if (!key) return { ok: false, error: "India search has not been configured." };
  if (!allow(context.user.id)) return { ok: false, error: "Too many searches. Try again in a minute." };
  const cacheKey = JSON.stringify([context.user.id, query]);
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.result;
  const result = await retrieveJooble(query, key);
  if (result.ok) {
    if (cache.size >= 64) cache.delete(cache.keys().next().value!);
    cache.set(cacheKey, { expires: Date.now() + 300_000, result });
  }
  return result;
}
