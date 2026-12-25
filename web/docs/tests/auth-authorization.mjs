// Run from web/ with node --test docs/tests/auth-authorization.mjs.
// Isolate Next's request store and the SDK. No real environment or network access.
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import ts from "typescript";

globalThis.AsyncLocalStorage ??= AsyncLocalStorage;
const require = createRequire(import.meta.url);
const { NextRequest } = require("next/server");
const origin = "https://jobtrack-v2-one.vercel.app";

function fixture() {
  const jar = new Map();
  const store = {
    get: name => jar.get(name),
    getAll: () => [...jar.values()],
    has: name => jar.has(name),
    set: (name, value, options) => jar.set(name, { name, value, ...options }),
    delete: name => jar.delete(name),
  };
  const env = {
    NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://example.invalid",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture", AUTH_RECOVERY_SECRET: "a".repeat(64),
  };
  const auth = {};
  const db = {};
  const modules = new Map();
  function load(path) {
    if (modules.has(path)) return modules.get(path);
    const file = path + ".ts";
    const source = readFileSync(file, "utf8");
    const code = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const exports = {};
    modules.set(path, exports);
    function dependency(id) {
      if (id === "server-only") return {};
      if (id === "next/headers") return { cookies: async () => store };
      if (id === "@supabase/ssr") return { createServerClient: () => ({ auth, from: table => db[table] }) };
      if (id.startsWith("@/")) return load(resolve("src", id.slice(2)));
      if (id.startsWith(".")) return load(resolve(dirname(file), id));
      return require(id);
    }
    new Function("exports", "require", "process", code)(exports, dependency, { env });
    return exports;
  }
  const route = name => load(resolve("src/app/auth", name, "route"));
  const post = (name, body, source = origin) => route(name).POST(new NextRequest(origin + "/auth/" + name, {
    method: "POST", headers: { origin: source }, body: JSON.stringify(body),
  }));
  return { env, auth, db, store, route, post, recovery: load(resolve("src/server/recovery")) };
}

const user = { id: "a", sessionId: "one", updatedAt: "first" };
const password = "SamplePassword123";
const reset = { password, confirmation: password };

test("recovery proof is scoped to identity, session, account version and expiry", async context => {
  const { recovery, store } = fixture();
  context.mock.method(Date, "now", () => 1_800_000_000_000);
  await recovery.grantRecovery(user);
  const proof = store.get("jobtrack-recovery");
  assert.equal(proof.httpOnly, true);
  assert.equal(proof.secure, true);
  assert.equal(await recovery.hasRecovery(user), true);
  for (const other of [{ id: "b" }, { sessionId: "two" }, { updatedAt: "second" }]) {
    assert.equal(await recovery.hasRecovery({ ...user, ...other }), false);
  }
  store.set(proof.name, proof.value.replace(/[a-f0-9]$/, char => char === "a" ? "b" : "a"));
  assert.equal(await recovery.hasRecovery(user), false);
  store.set(proof.name, proof.value);
  Date.now.mock.mockImplementation(() => 1_800_000_600_000);
  assert.equal(await recovery.hasRecovery(user), false);
});

test("ordinary sessions cannot reset a password and successful recovery clears state", async () => {
  const { auth, recovery, post, store } = fixture();
  auth.getClaims = async () => ({ data: { claims: { sub: user.id, session_id: user.sessionId, role: "authenticated" } } });
  auth.getUser = async () => ({ data: { user: { id: user.id, updated_at: user.updatedAt, email_confirmed_at: "confirmed" } } });
  let updates = 0;
  auth.updateUser = async () => { updates++; return { error: null }; };
  auth.signOut = async ({ scope }) => { assert.equal(scope, "global"); return { error: null }; };
  assert.equal((await post("reset", reset)).status, 403);
  await recovery.grantRecovery(user);
  assert.equal((await post("reset", { ...reset, confirmation: "wrong" })).status, 400);
  assert.equal((await post("reset", reset)).status, 200);
  assert.equal(store.has("jobtrack-recovery"), false);
  assert.equal((await post("reset", reset)).status, 403);
  assert.equal(updates, 1);
});

test("mutations reject foreign origins, and disabled Google and missing recovery configuration fail closed", async () => {
  const { post, env } = fixture();
  for (const name of ["login", "logout", "register", "google", "confirm", "recovery", "reset"]) {
    assert.equal((await post(name, {}, "https://example.invalid")).status, 403);
  }
  assert.equal((await post("google", {})).status, 503);
  delete env.AUTH_RECOVERY_SECRET;
  assert.equal((await post("recovery", { email: "test@example.invalid" })).status, 503);
  assert.equal((await post("confirm", { type: "recovery", token_hash: "a".repeat(64) })).status, 503);
});

test("Google callback requires a pending flow and never forwards arbitrary destinations", async () => {
  const { env, route, store, auth } = fixture();
  env.GOOGLE_AUTH_ENABLED = "true";
  const callback = () => route("callback").GET(new NextRequest(origin + "/auth/callback?code=expired&next=https://example.invalid"));
  assert.equal((await callback()).headers.get("location"), origin + "/login?notice=google-error");
  store.set("jobtrack-oauth-next", "/demo");
  auth.exchangeCodeForSession = async () => ({ data: { session: null }, error: { code: "flow_state_expired" } });
  assert.equal((await callback()).headers.get("location"), origin + "/login?notice=google-error");
  assert.equal(store.has("jobtrack-oauth-next"), false);
});

test("initialization is idempotent, preserves custom values and retries partial failures", async () => {
  const { auth, db, post } = fixture();
  const rows = new Map();
  let fail = true;
  auth.getClaims = async () => ({ data: { claims: { sub: "owner", session_id: "one", role: "authenticated" } } });
  auth.getUser = async () => ({ data: { user: { id: "owner", email_confirmed_at: "yes", user_metadata: { display_name: "  Jane   Doe  " } } } });
  for (const table of ["profiles", "user_settings"]) {
    const owner = table === "profiles" ? "id" : "user_id";
    db[table] = {
      upsert(input, options) {
        assert.equal(input[owner], "owner");
        assert.deepEqual(options, { onConflict: owner, ignoreDuplicates: true });
        if (table === "user_settings" && fail) return { error: true };
        const exists = rows.has(table);
        if (!exists) rows.set(table, { weekly_goal: 10, ...input });
        return { select: async () => ({ data: exists ? [] : [{ id: "owner" }] }) };
      },
      update(fields) {
        return { eq: (key, id) => {
          assert.equal(key, owner);
          assert.equal(id, "owner");
          return { select: () => ({ single: async () => {
            Object.assign(rows.get(table), fields);
            return { data: { id } };
          } }) };
        } };
      },
    };
  }
  assert.equal((await post("account", { action: "initialize" })).status, 503);
  assert.equal(rows.get("profiles").display_name, "Jane Doe");
  fail = false;
  const results = await Promise.all([1, 2, 3].map(() => post("account", { action: "initialize" })));
  assert(results.every(r => r.ok));
  assert.equal(rows.get("user_settings").weekly_goal, 10);
  assert.equal((await post("account", { action: "profile", name: "New Name" })).status, 200);
  assert.equal((await post("account", { action: "goal", goal: 35 })).status, 200);
  for (const input of [{ action: "profile", name: " " }, { action: "goal", goal: 0 },
    { action: "goal", goal: 1000 }, { action: "goal", goal: 1.2 }, { action: "goal", goal: 5, user_id: "other" },
    { action: "profile", name: "Forged", id: "other" }]) {
    assert.equal((await post("account", input)).status, 400);
  }
  await post("account", { action: "initialize" });
  assert.equal(rows.get("profiles").display_name, "New Name");
  assert.equal(rows.get("user_settings").weekly_goal, 35);
  auth.getClaims = async () => ({ data: null });
  assert.equal((await post("account", { action: "goal", goal: 2 })).status, 401);
  assert.equal((await post("account", { action: "initialize" }, "https://example.invalid")).status, 403);
});

test("login errors do not disclose account existence and invalid registration never reaches Auth", async () => {
  const { auth, post } = fixture();
  const input = { email: "user@example.invalid", password };
  const messages = [];
  for (const code of ["email_not_confirmed", "invalid_credentials"]) {
    auth.signInWithPassword = async () => ({ error: { code }, data: { session: null } });
    const response = await post("login", input);
    assert.equal(response.status, 401);
    messages.push(await response.json());
  }
  assert.deepEqual(messages[0], messages[1]);
  assert.equal((await post("login", { email: "bad", password })).status, 400);
  assert.equal((await post("register", { action: "register", ...input, fullName: "Test", confirmation: "wrong" })).status, 400);
  assert.equal((await post("confirm", { type: "email", token_hash: "bad" })).status, 400);
});
