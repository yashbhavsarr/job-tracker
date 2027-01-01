import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

export const baseURL = "http://localhost:3100";
export const supabaseURL = "http://127.0.0.1:54321";
const file = ".env.e2e.local";
const env = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : process.env;
const key = env.E2E_SUPABASE_PUBLISHABLE_KEY;
const accounts = [
  { email: env.E2E_EMAIL_A, password: env.E2E_PASSWORD_A },
  { email: env.E2E_EMAIL_B, password: env.E2E_PASSWORD_B },
];

function testTarget() {
  if (!env.E2E_SUPABASE_URL && !key && accounts.every(a => !a.email && !a.password)) {
    if (process.env.E2E_REQUIRE_AUTH === "1") throw new Error("Authenticated E2E configuration is required.");
    return null;
  }
  if (env.E2E_SUPABASE_URL !== supabaseURL || !key?.startsWith("sb_publishable_") ||
      accounts.some(a => !a.email || !a.password) ||
      accounts[0].email?.toLowerCase() === accounts[1].email?.toLowerCase()) {
    throw new Error("Require local Supabase, a publishable key and two distinct dedicated accounts. See e2e/README.md.");
  }
  return { key, accounts: accounts.map(a => ({ email: a.email!, password: a.password! })) };
}

export const target = testTarget();
