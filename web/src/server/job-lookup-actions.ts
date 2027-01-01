"use server";

import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { createLookupLimiter, planLookup, retrievePosting, type LookupResult } from "./job-lookup";

const allowLookup = createLookupLimiter();

export async function lookupJobPosting(input: unknown): Promise<LookupResult> {
  const context = await getAccountContext();
  if (!context || await hasRecovery(context.user)) return { ok: false, error: "Please log in again." };
  if (!planLookup(input)) return { ok: false, error: "Automatic lookup supports individual Greenhouse and Lever postings only. Paste the posting text instead." };
  if (!allowLookup(context.user.id)) return { ok: false, error: "Too many lookup requests. Try again in a minute or paste the posting text." };
  return retrievePosting(input);
}
