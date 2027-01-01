"use server";

import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { createLookupLimiter } from "./job-lookup";
import { retrieveBoard } from "./job-discovery";
import { parseCatalog, type Feed } from "../features/discover/model";

const allowRefresh = createLookupLimiter();

export async function discoverJobs(input: unknown): Promise<{ feeds: Feed[]; error?: string }> {
  const context = await getAccountContext();
  if (!context || await hasRecovery(context.user)) return { feeds: [], error: "Please log in again." };
  const catalog = parseCatalog(input);
  if (!catalog?.length) return { feeds: [], error: "Add up to three valid public employer boards." };
  if (!allowRefresh(context.user.id)) return { feeds: [], error: "Too many refreshes. Try again in a minute." };
  return { feeds: await Promise.all(catalog.filter(board => board.provider !== "Ashby").map(board => retrieveBoard(board))) };
}
