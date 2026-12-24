// Run interactively from web/. No credentials are accepted on the command line.
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseEnv } from "node:util";

const project = "txdcgvimjhlncgesrrxv";
const origin = `https://${project}.supabase.co`;
const config = parseEnv(readFileSync(".env.local", "utf8"));
const key = config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const linked = readFileSync("supabase/.temp/project-ref", "utf8").trim();
const tables = [
  "profiles", "user_settings", "companies", "applications", "application_status_history",
  "recruiters", "interviews", "tasks", "resumes",
];
const prefix = "JT25-";
const cleanupOnly = process.argv[2] === "--cleanup";
const run = cleanupOnly ? process.argv[3] : prefix + randomUUID();
const role = "Temporary isolation test";
const today = new Date().toISOString().slice(0, 10);

function requireCondition(ok, message) {
  if (!ok) throw new Error(message);
}

function verifyTarget() {
  requireCondition(linked === project && config.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "") === origin,
    "The linked project and configured URL must both match JobTrack 2.0.");
  requireCondition(key?.startsWith("sb_publishable_"), "A publishable key is required.");
  requireCondition(process.stdin.isTTY && process.stdout.isTTY, "Use an interactive terminal.");
  requireCondition((process.argv.length === 2 || (cleanupOnly && process.argv.length === 4)) &&
    /^JT25-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(run),
  "Use no arguments or --cleanup followed by the exact run marker.");
}

function expectSuccess(result, action) {
  if (result.error) {
    const code = result.error.code ?? result.error.status;
    throw new Error(action + " failed (" + (/^[A-Z0-9_]{3,40}$/i.test(String(code)) ? code : "unknown") + ").");
  }
  return result.data;
}

async function signIn(label, prompt) {
  const client = createClient(origin, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const email = (await prompt(label + " test email: ")).trim();
  const password = await prompt(label + " password (hidden): ", true);
  const data = expectSuccess(await client.auth.signInWithPassword({ email, password }), label + " sign-in");
  requireCondition(data.session && data.user?.id, "Missing authenticated session.");
  return { label, client, id: data.user.id, name: run + "-" + label };
}

async function assertEmpty(user) {
  for (const table of tables) {
    const rows = expectSuccess(await user.client.from(table).select("id").limit(1), "Preflight " + table);
    requireCondition(rows.length === 0, "Use two new dedicated users with no existing records.");
  }
}

async function createRecords(user) {
  const { client, name, id } = user;
  const company = expectSuccess(await client.from("companies").insert({ name })
    .select("id,user_id,name").single(), "Company creation");
  requireCondition(company.user_id === id && company.name === name, "Wrong company owner or marker.");
  user.company = company.id;
  const application = expectSuccess(await client.from("applications")
    .insert({ company_id: user.company, role, status: "applied", applied_on: today, notes: name })
    .select("id,user_id,company_id,notes").single(), "Application creation");
  requireCondition(application.user_id === id && application.company_id === user.company &&
    application.notes === name, "Wrong application owner or marker.");
  user.application = application.id;
}

async function checkHistory(user, statuses) {
  const rows = expectSuccess(await user.client.from("application_status_history")
    .select("id,user_id,application_id,event_no,previous_status,new_status")
    .eq("application_id", user.application).order("event_no"), "History read");
  requireCondition(rows.length === statuses.length && rows.every((row, i) =>
    row.user_id === user.id && row.application_id === user.application &&
    row.event_no === i + 1 && row.previous_status === (statuses[i - 1] ?? null) &&
    row.new_status === statuses[i]), "Unexpected history sequence.");
  return rows;
}

async function checkIsolation(user, other) {
  const { client, id, application, name } = user;
  const initial = await checkHistory(user, ["applied"]);
  const foreign = await checkHistory(other, ["applied"]);
  const read = expectSuccess(await client.from("applications").select("id").eq("id", other.application), "Cross-user read");
  requireCondition(read.length === 0, "Cross-user application visible.");
  const history = expectSuccess(await client.from("application_status_history").select("id")
    .eq("id", foreign[0].id), "Cross-user history read");
  requireCondition(history.length === 0, "Cross-user history visible.");
  const update = expectSuccess(await client.from("applications").update({ notes: name })
    .eq("id", other.application).eq("user_id", other.id).eq("notes", other.name).select("id"), "Cross-user update");
  requireCondition(update.length === 0, "Cross-user update succeeded.");
  const forged = await client.from("companies").insert({ user_id: other.id, name: name + "-forged" });
  requireCondition(forged.error?.code === "42501", "Forged ownership was not rejected as expected.");
  const link = await client.from("applications").update({ company_id: other.company, status: "offer" })
    .eq("id", application).eq("user_id", id).eq("notes", name);
  requireCondition(link.error?.code === "23503", "Cross-user foreign key was not rejected.");
  const unchanged = expectSuccess(await client.from("applications").select("status,company_id")
    .eq("id", application).eq("user_id", id).single(), "Rejected transition rollback");
  requireCondition(unchanged.status === "applied" && unchanged.company_id === user.company,
    "A rejected status change was persisted.");
  await checkHistory(user, ["applied"]);
  const fake = await client.from("application_status_history").insert({
    user_id: id, application_id: application, event_no: 2, previous_status: "applied", new_status: "offer",
  });
  requireCondition(fake.error?.code === "42501", "History insert was not rejected.");
  const edit = await client.from("application_status_history").update({ new_status: "offer" })
    .eq("id", initial[0].id).eq("user_id", id).eq("application_id", application);
  requireCondition(edit.error?.code === "42501", "History update was not rejected.");
}

async function changeStatus(user) {
  const { client, id, application, name } = user;
  const change = () => client.from("applications").update({ status: "interview" })
    .eq("id", application).eq("user_id", id).eq("notes", name).select("id,status").single();
  const row = expectSuccess(await change(), "Own status update");
  requireCondition(row.status === "interview", "Status did not change.");
  await checkHistory(user, ["applied", "interview"]);
  expectSuccess(await change(), "Repeat status update");
  await checkHistory(user, ["applied", "interview"]);
}

async function checkDelete(user, other) {
  const deleted = expectSuccess(await user.client.from("applications").delete()
    .eq("id", other.application).eq("user_id", other.id).eq("notes", other.name).select("id"), "Cross-user delete");
  requireCondition(deleted.length === 0, "Cross-user deletion succeeded.");
  const events = await checkHistory(user, ["applied", "interview"]);
  const direct = await user.client.from("application_status_history").delete()
    .eq("id", events[0].id).eq("application_id", user.application).eq("user_id", user.id);
  requireCondition(direct.error?.code === "42501", "History delete was not rejected.");
  await checkHistory(user, ["applied", "interview"]);
}

async function cleanup(user) {
  const { client, id, name } = user;
  const companies = expectSuccess(await client.from("companies").select("id,name")
    .eq("user_id", id).in("name", [name, run + "-A-forged", run + "-B-forged"]), "Cleanup lookup");
  for (const company of companies) {
    const apps = expectSuccess(await client.from("applications").select("id,notes,role")
      .eq("company_id", company.id).eq("user_id", id), "Cleanup application lookup");
    requireCondition(apps.length <= 1 && apps.every(app => app.notes === name && app.role === role),
      "Unexpected linked applications. Stop for manual review.");
    const contacts = expectSuccess(await client.from("recruiters").select("id")
      .eq("company_id", company.id).eq("user_id", id), "Cleanup recruiter lookup");
    requireCondition(contacts.length === 0, "Unexpected recruiters. Stop for manual review.");
    for (const app of apps) {
      for (const table of ["tasks", "interviews"]) {
        const children = expectSuccess(await client.from(table).select("id")
          .eq("application_id", app.id).eq("user_id", id), "Cleanup child lookup");
        requireCondition(children.length === 0, "Unexpected child records. Stop for manual review.");
      }
      const removed = expectSuccess(await client.from("applications").delete()
        .eq("id", app.id).eq("user_id", id).eq("company_id", company.id)
        .eq("notes", name).eq("role", role).select("id"), "Own application deletion");
      requireCondition(removed.length === 1, "Expected one deleted application.");
      const history = expectSuccess(await client.from("application_status_history").select("id")
        .eq("application_id", app.id), "Cascade check");
      requireCondition(history.length === 0, "History remained after application deletion.");
    }
    const deleted = expectSuccess(await client.from("companies").delete()
      .eq("id", company.id).eq("user_id", id).eq("name", company.name).select("id"), "Own company deletion");
    requireCondition(deleted.length === 1, "Expected one deleted company.");
  }
  await assertEmpty(user);
}

async function main() {
  verifyTarget();
  let hidden = false;
  const output = new Writable({ write(chunk, encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  } });
  const input = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  const prompt = async (label, secret = false) => {
    process.stdout.write(label);
    hidden = secret;
    try { return await input.question(""); }
    finally { hidden = false; if (secret) process.stdout.write("\n"); }
  };
  try {
    console.log("JobTrack 2.0 test marker:", run);
    const a = await signIn("A", prompt);
    const b = await signIn("B", prompt);
    requireCondition(a.id !== b.id, "Two different dedicated accounts are required.");
    if (!cleanupOnly) {
      await assertEmpty(a);
      await assertEmpty(b);
      if (await prompt("Type CREATE to authorize temporary records for these two users: ") !== "CREATE") return;
      await createRecords(a);
      await createRecords(b);
      await checkIsolation(a, b);
      await checkIsolation(b, a);
      await changeStatus(a);
      await changeStatus(b);
      console.log("Own CRUD through update, isolation, forged ownership, foreign keys and history checks passed.");
    }
    if (await prompt("Type DELETE to authorize deletion checks and cleanup for this marker only: ") !== "DELETE") {
      console.log("No deletion performed. Keep the marker for cleanup.");
      return;
    }
    if (!cleanupOnly) {
      await checkDelete(a, b);
      await checkDelete(b, a);
    }
    await cleanup(a);
    await cleanup(b);
    console.log("Cleanup passed. Both test accounts have no visible application records.");
  } finally {
    input.close();
  }
}

main().catch(error => {
  const message = error instanceof Error && !/https?:|@|token|key|password/i.test(error.message)
    ? error.message : "Check local configuration and network access.";
  console.error("Stopped:", message, "If records were created, use --cleanup with the marker above.");
  process.exitCode = 1;
});
