import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { load } from "./load-ts.mjs";

const model = load("features/recruiters/model");
const validation = load("features/recruiters/validation", { zod: { z } });
const id = "898eb5f5-be56-4f57-93b0-e2f87061a540";
const fields = {
  name: "  Recruiter  ", email: " Test@Example.COM ", phone: "+1 (555) 123-4567",
  designation: "Recruiter", notes: "Notes", linkedin: "https://www.linkedin.com/in/profile?trk=share",
};

test("contact validation normalizes safe values and rejects unsafe links and forged owners", () => {
  const contact = validation.contactFields.parse(fields);
  assert.equal(contact.email, "test@example.com");
  assert.equal(contact.name, "Recruiter");
  assert.equal(contact.linkedin, "https://www.linkedin.com/in/profile");
  for (const value of ["javascript:alert(1)", "https://linkedin.com.evil.test/in/a", "https://linkedin.com@evil.test/in/a"]) {
    assert.equal(validation.linkedin.safeParse(value).success, false);
  }
  assert.equal(validation.phone.safeParse("555;1234567").success, false);
  assert.equal(validation.email.safeParse("contact@example.test?subject=x").success, false);
  const create = { action: "create", company: "Acme", requestId: id, fields };
  assert.ok(validation.recruiterChange.safeParse(create).success);
  assert.equal(validation.recruiterChange.safeParse({ ...create, user_id: id }).success, false);
});

test("directory searches across pages and limits recruiter choices to matching companies", () => {
  const records = Array.from({ length: 20 }, (_, i) => ({
    id: String(i), name: "Contact " + i, email: "person" + i + "@example.com",
    company: i === 19 ? "Acme" : "Other", createdAt: String(i).padStart(2, "0"),
  }));
  assert.equal(model.directory(records, "PERSON19", "", false, 3).items[0].id, "19");
  assert.equal(model.directory(records, "", "Other", true, 1).items[0].id, "18");
  assert.equal(model.directory(records, "acme", "", false, 1).count, 1);
  assert.equal(model.eligibleContacts(records, " acmE ").length, 1);
  assert.ok(model.duplicateEmail(records, " PERSON19@EXAMPLE.COM "));
  assert.equal(model.duplicateEmail(records, "person19@example.com", "19"), false);
});

test("application saves retain the original RPC unless the user explicitly changes the link", async () => {
  const calls = [];
  const client = { rpc: (name, args) => { calls.push({ name, args }); return { error: null }; } };
  const appFields = load("features/applications/fields");
  const apps = load("server/applications", {
    "@/features/interviews/model": load("features/interviews/model", { "../applications/fields": appFields }),
  });
  const { mutateApplication } = load("server/application-actions", {
    zod: { z }, "next/cache": { revalidatePath() {} }, "./applications": apps,
    "./auth": { getAccountContext: async () => ({ user: { id: "owner" }, client }) },
    "./recovery": { hasRecovery: async () => false },
    "@/features/applications/fields": appFields,
    "@/features/applications/validation": load("features/applications/validation", {
      zod: { z }, "@/types/application": load("types/application"),
    }),
  });
  const change = {
    action: "save", id, version: "2026-01-01T00:00:00Z",
    fields: { ...appFields.blankApplication("2026-01-01"), company: "Acme", role: "Engineer" },
  };
  assert.deepEqual(await mutateApplication(change), {});
  assert.deepEqual(await mutateApplication({ ...change, recruiterId: id }), {});
  assert.deepEqual(await mutateApplication({ ...change, recruiterId: null }), {});
  assert.equal(calls[0].name, "save_application");
  assert.equal(calls[1].name, "save_application_with_recruiter");
  assert.equal(calls[1].args.p_recruiter_id, id);
  assert.equal(calls[2].name, "save_application_with_recruiter");
  assert.equal(calls[2].args.p_recruiter_id, undefined);
  assert.ok((await mutateApplication({ ...change, recruiterId: "bad" })).error);
  assert.equal(calls.length, 3);
});
