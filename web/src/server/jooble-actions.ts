"use server";

import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { createJoobleLimiter, joobleKey, retrieveJooble } from "./jooble";
import { parseJoobleQuery, type JoobleResult } from "../features/discover/jooble-model";

const allow = createJoobleLimiter();

export async function searchJooble(input: unknown): Promise<JoobleResult> {
  const context = await getAccountContext();
  if (!context || await hasRecovery(context.user)) return { ok: false, error: "Please log in again." };
  const query = parseJoobleQuery(input);
  if (!query) return { ok: false, error: "Enter a job keyword and location." };
  const key = joobleKey();
  if (!key) return { ok: false, error: "India search has not been configured." };
  if (!allow(context.user.id)) return { ok: false, error: "Too many searches. Try again in a minute." };
  return retrieveJooble(query, key);
}
