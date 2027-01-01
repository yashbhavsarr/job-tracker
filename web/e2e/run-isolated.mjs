import { spawnSync } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

// CI-only: the workflow starts a fresh disposable stack and discards it.
// Do not create accounts in a shared or developer-owned stack.
if (process.env.GITHUB_ACTIONS !== "true" || existsSync(".env.e2e.local")) {
  throw new Error("This runner requires a fresh GitHub Actions stack with no local E2E file.");
}
const url = "http://127.0.0.1:54321";
const status = spawnSync("node_modules/.bin/supabase", ["status", "--output", "json", "--override-name", "api.url=E2E_SUPABASE_URL", "--override-name", "auth.publishable_key=E2E_SUPABASE_PUBLISHABLE_KEY"], { encoding: "utf8" });
if (status.status !== 0) throw new Error("Local Supabase status failed.");
let local;
try { local = JSON.parse(status.stdout); } catch { throw new Error("Could not read local stack status."); }
const key = local.E2E_SUPABASE_PUBLISHABLE_KEY;
if (local.E2E_SUPABASE_URL !== url || typeof key !== "string" || !key.startsWith("sb_publishable_")) {
  throw new Error("Refusing to provision accounts outside the expected local stack.");
}
const accounts = [];
for (let i = 0; i < 2; i++) {
  const email = "jobtrack-e2e-" + randomUUID() + "@example.com";
  const password = randomBytes(24).toString("hex");
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data, error } = await client.auth.signUp({ email, password });
  if (error || !data.session || !data.user) throw new Error("Could not create a confirmed local test account.");
  accounts.push({ email, password });
}
console.log("Two distinct disposable local accounts provisioned.");
const env = {
  ...process.env,
  E2E_REQUIRE_AUTH: "1",
  E2E_SUPABASE_URL: url,
  E2E_SUPABASE_PUBLISHABLE_KEY: key,
  E2E_EMAIL_A: accounts[0].email, E2E_PASSWORD_A: accounts[0].password,
  E2E_EMAIL_B: accounts[1].email, E2E_PASSWORD_B: accounts[1].password,
  AUTH_RECOVERY_SECRET: randomBytes(32).toString("hex"),
  GOOGLE_AUTH_ENABLED: "false",
};
const directory = mkdtempSync(join(tmpdir(), "jobtrack-e2e-"));
try {
  const report = join(directory, "results.json");
  const result = spawnSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test",
    "--forbid-only", "--fail-on-flaky-tests", "--reporter=list,json"],
    { env: { ...env, PLAYWRIGHT_JSON_OUTPUT_NAME: report }, stdio: "inherit" });
  if (result.error || result.status !== 0) throw new Error("Browser regression failed.");
  const { stats } = JSON.parse(readFileSync(report, "utf8"));
  if (!stats?.expected || stats.skipped || stats.unexpected || stats.flaky) {
    throw new Error("Release regression requires all browser tests to run and pass without retries or skips.");
  }
  console.log(stats.expected + " browser tests passed without skips.");
} finally { rmSync(directory, { recursive: true, force: true }); }
