import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { load } from "./load-ts.mjs";

const fields = load("features/applications/fields");
const { readPages } = load("server/read-pages");
const applications = load("server/applications", {
  "@/features/applications/fields": fields,
  "@/features/interviews/model": load("features/interviews/model", { "../applications/fields": fields }),
});
const { applicationPage } = load("features/applications/filtering");

test("pagination exhausts short API pages, even without a count, and rejects partial failures", async () => {
  const rows = Array.from({ length: 1103 }, (_, i) => i);
  for (const count of [rows.length, null]) {
    const offsets = [];
    const data = await readPages({
      range(from, to) {
        offsets.push(from);
        return { data: rows.slice(from, Math.min(to + 1, from + 200)), count, error: null };
      },
    });
    assert.deepEqual(data, rows);
    assert.equal(offsets.length, count === null ? 7 : 6);
  }
  assert.equal(await readPages({
    range: from => from ? { data: null, error: true } : { data: [1], count: 5 },
  }), null);
  assert.equal(await readPages({
    range: () => ({ data: [], count: 5 }),
  }), null);
});

test("combined filters, counts and sorting precede slicing and clamp the last page", () => {
  const records = Array.from({ length: 610 }, (_, i) => ({
    id: String(i), role: "Engineer", company: "Acme", status: "Applied", mode: "Remote",
    location: "London", submittedOn: "2026-12-09",
  }));
  records[609].role = "Architect";
  records[608].submittedOn = null;
  const filters = {
    query: "ACME", status: "Applied", mode: "Remote", location: "London",
    from: "2026-12-09", to: "2026-12-09",
  };
  const result = applicationPage(records, filters, "role", false, 1);
  assert.equal(result.count, 609);
  assert.equal(result.items[0].id, "609");
  assert.equal(applicationPage(records, { ...filters, query: "architect" }, "role", true, 200).current, 1);
  assert.equal(applicationPage(records, filters, "role", true, 200).current, 102);
  assert.equal(applicationPage([], filters, "role", true, 3).current, 1);
});

test("mutations require a verified session, reject forged ownership and preserve retry keys", async () => {
  const requests = [];
  let recovery = true;
  let user = null;
  const client = {
    rpc(name, args) {
      requests.push({ name, args });
      return { error: null };
    },
  };
  const { mutateApplication } = load("server/application-actions", {
    zod: { z },
    "next/cache": { revalidatePath() {} },
    "./auth": { getAccountContext: async () => user ? { client, user } : null },
    "./recovery": { hasRecovery: async () => recovery },
    "./applications": applications,
    "@/features/applications/fields": fields,
    "@/features/applications/validation": load("features/applications/validation", {
      zod: { z }, "@/types/application": load("types/application"),
    }),
  });
  const change = {
    action: "save", requestId: "898eb5f5-be56-4f57-93b0-e2f87061a540",
    fields: { ...fields.blankApplication("2025-01-01"), company: "Acme", role: "Engineer" },
  };
  assert.ok((await mutateApplication(change)).error);
  user = { id: "owner" };
  assert.ok((await mutateApplication(change)).error);
  recovery = false;
  assert.ok((await mutateApplication({ ...change, user_id: "other" })).error);
  assert.ok((await mutateApplication({ ...change, requestId: undefined })).error);
  assert.equal(requests.length, 0);
  assert.deepEqual(await mutateApplication(change), {});
  assert.deepEqual(await mutateApplication(change), {});
  assert.equal(requests[0].name, "save_application");
  assert.equal(requests[0].args.p_request_id, change.requestId);
  assert.deepEqual(requests[0], requests[1]);
  assert.equal("user_id" in requests[0].args, false);
});
