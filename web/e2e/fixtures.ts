import { randomUUID } from "node:crypto";
import { expect, request } from "@playwright/test";
import { test as base } from "./diagnostics";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";
import { ownedPath } from "../src/features/resumes/model";
import { baseURL, supabaseURL, target } from "./target";

export async function signIn(index: number) {
  if (!target) throw new Error("Isolated test target required.");
  const credentials = target.accounts[index];
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
  try {
    const response = await api.post("/auth/login", { data: credentials, maxRedirects: 0 });
    if (!response.ok()) throw new Error("Dedicated account login failed.");
    const state = await api.storageState();
    if (!state.cookies.some(cookie => cookie.name.includes("-auth-token"))) throw new Error("Missing test session.");
    const db = createClient<Database>(supabaseURL, target.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await db.auth.signInWithPassword(credentials);
    if (error || !data.user) throw new Error("Local database login failed.");
    return { state, db, owner: data.user.id };
  } finally {
    await api.dispose();
  }
}

type Account = Awaited<ReturnType<typeof signIn>>;
type Fixture = { templates?: boolean; name: string; account: Account; paths: Set<string> };

export async function cleanup({ account: { db, owner }, name, paths, templates }: Fixture) {
  if (templates) {
    const result = await db.from("application_templates").delete().match({ user_id: owner, name });
    if (result.error) throw new Error("Template fixture cleanup failed.");
  }
  const tasks = await db.from("tasks").delete().eq("user_id", owner).in("title", [name, name + " edited"]);
  if (tasks.error) throw new Error("Task fixture cleanup failed.");
  const company = await db.from("companies").select("id").match({ user_id: owner, name }).maybeSingle();
  if (company.error) throw new Error("Could not identify fixture company.");
  if (company.data) {
    const scope = { user_id: owner, company_id: company.data.id };
    const apps = await db.from("applications").delete().match(scope).in("role", [name, name + " second"]);
    const contacts = await db.from("recruiters").delete().match({ ...scope, name });
    const remaining = await db.from("applications").select("id").match(scope).limit(1);
    const recruiters = await db.from("recruiters").select("id").match(scope).limit(1);
    if (apps.error || contacts.error || remaining.error || recruiters.error || remaining.data.length || recruiters.data.length) {
      throw new Error("Fixture company is still in use.");
    }
    const deleted = await db.from("companies").delete().match({ user_id: owner, id: company.data.id, name });
    if (deleted.error) throw new Error("Fixture company cleanup failed.");
  }
  for (const path of paths) {
    if (!ownedPath(path, owner)) throw new Error("Unsafe fixture path.");
    const row = await db.from("resumes").select("id, name").match({ user_id: owner, storage_path: path }).maybeSingle();
    if (row.error) throw new Error("Fixture lookup failed.");
    if (row.data) {
      if (![name, name + " renamed"].includes(row.data.name)) throw new Error("Unexpected résumé name.");
      const marked = await db.from("resumes").update({ deleting: true, is_default: false })
        .match({ user_id: owner, id: row.data.id, storage_path: path }).select("id").single();
      if (marked.error) throw new Error("Fixture still linked.");
    }
    const removed = await db.storage.from("resumes").remove([path]);
    if (removed.error) throw new Error("Fixture storage cleanup failed.");
    if (row.data) {
      const deleted = await db.from("resumes").delete()
        .match({ user_id: owner, id: row.data.id, storage_path: path, deleting: true }).select("id").single();
      if (deleted.error) throw new Error("Fixture metadata cleanup failed.");
    }
  }
}

export const test = base.extend<{ fixture: Fixture }, { accounts: Account[] }>({
  accounts: [async ({}, provide) => {
    const accounts = await Promise.all([signIn(0), signIn(1)]);
    if (accounts[0].owner === accounts[1].owner) throw new Error("Require two different accounts.");
    await provide(accounts);
  }, { scope: "worker" }],
  storageState: async ({ accounts }, provide) => provide(accounts[0].state),
  fixture: async ({ page, accounts }, provide) => {
    const fixture: Fixture = { name: "JT-E2E-" + randomUUID(), account: accounts[0], paths: new Set<string>() };
    page.on("request", req => {
      const prefix = supabaseURL + "/storage/v1/object/resumes/";
      if (req.method() !== "POST" || !req.url().startsWith(prefix)) return;
      const path = req.url().slice(prefix.length).split("?")[0];
      if (ownedPath(path, fixture.account.owner)) fixture.paths.add(path);
    });
    try {
      await provide(fixture);
    } finally {
      await cleanup(fixture);
    }
  },
});

export { expect };
