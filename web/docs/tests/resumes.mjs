import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { load } from "./load-ts.mjs";

const model = load("features/resumes/model", { zod: { z } });
const owner = "00000000-0000-4000-8000-000000000001";
const path = owner + "/6aa8ab03-5d7b-4677-8ef1-186888c3bb13.pdf";
const sample = "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n";
const pdf = Buffer.from(sample + "xref\n0 2\n0000000000 65535 f\n0000000009 00000 n\ntrailer\n<< /Size 2 /Root 1 0 R >>\nstartxref\n" + sample.length + "\n%%EOF\n");

test("PDF checks enforce size, header, trailer and cross-reference offsets", () => {
  assert.ok(model.validPdf(pdf));
  assert.ok(!model.validPdf(Buffer.from("not-a-pdf")));
  assert.ok(!model.validPdf(pdf.subarray(0, -6)));
  assert.ok(!model.validPdf(Buffer.from(pdf.toString().replace("startxref\n" + sample.length, "startxref\n0"))));
  assert.ok(!model.validPdf(Buffer.concat([pdf, Buffer.alloc(model.maxBytes)])));
  const padded = pdf.toString().replace("startxref\n" + sample.length, "startxref\n" + (model.maxBytes - pdf.length + sample.length - 5));
  const exact = Buffer.from(sample + " ".repeat(model.maxBytes - padded.length) + padded.slice(sample.length));
  assert.equal(exact.length, model.maxBytes);
  assert.ok(model.validPdf(exact));
});

test("only owned UUID paths are accepted", () => {
  assert.ok(model.ownedPath(path, owner));
  for (const invalid of [path + "/extra", owner + "/../cv.pdf", owner + "/cv.pdf", "other/" + path]) {
    assert.ok(!model.ownedPath(invalid, owner));
  }
});

test("failed metadata writes clean up, but a committed upload survives a lost response", async () => {
  let committed = false;
  let removed = 0;
  const client = {
    storage: { from: () => ({
      download: () => ({ data: new Blob([pdf], { type: "application/pdf" }) }),
      remove: () => { removed++; return { error: null }; },
    }) },
    from: () => ({
      select() { return this; }, eq() { return this; }, order() { return this; }, limit() { return this; },
      match() { return this; }, maybeSingle() { return { data: committed ? { id: "saved" } : null }; },
      insert() { return { error: { code: "failure" } }; },
    }),
  };
  const actions = load("server/resume-actions", {
    "next/cache": { revalidatePath() {} }, "@/features/resumes/model": model,
    "./auth": { getAccountContext: async () => ({ user: { id: owner }, client }) },
    "./recovery": { hasRecovery: async () => false },
  });
  assert.ok((await actions.finishUpload(path, "CV")).error);
  assert.equal(removed, 1);
  committed = true;
  assert.deepEqual(await actions.finishUpload(path, "CV"), {});
  assert.equal(removed, 1);
  assert.ok((await actions.finishUpload("other/" + path, "CV")).error);
  assert.equal(removed, 1);
});

test("defaults apply only to new applications and unchanged links stay untouched", () => {
  const choices = [{ id: "new", isDefault: true }, { id: "old", isDefault: false }];
  assert.equal(model.initialResume(choices), "new");
  assert.equal(model.initialResume(choices, {}), "");
  assert.equal(model.initialResume(choices, { linkedResume: { id: "old" } }), "old");
  assert.equal(model.resumeChange("old", "old"), undefined);
  assert.equal(model.resumeChange("", "old"), null);
  assert.equal(model.resumeChange("new", "old"), "new");
});

test("metrics follow current links and distinct recorded milestones, excluding saved-only roles", () => {
  const metrics = load("features/analytics/metrics", {
    "@/types/application": load("types/application"),
    "../applications/fields": load("features/applications/fields"),
  });
  const { byResume } = load("features/resumes/analytics", { "../analytics/metrics": metrics });
  const links = [
    { id: "a", resumeId: "v1", appliedOn: "2026-01-01", status: "Withdrawn" },
    { id: "b", resumeId: "v1", appliedOn: "2026-01-01", status: "Interview" },
    { id: "c", resumeId: "v2", appliedOn: null, status: "Saved" },
  ];
  const events = ["Interview", "Interview", "Offer", "Offer"].map(status => ({ applicationId: "a", status }));
  const summary = byResume([...links, links[0]], events, "2026-01-02");
  assert.equal(summary("v1").metrics.submitted, 2);
  assert.equal(summary("v1").metrics.responded, 1);
  assert.equal(summary("v1").metrics.interviewed, 1);
  assert.equal(summary("v1").metrics.offers, 1);
  assert.equal(summary("v1").metrics.responseRate, 50);
  assert.equal(summary("v1").metrics.conversionRate, 100);
  assert.equal(summary("v2").applications.length, 1);
  assert.equal(summary("v2").metrics.responseRate, null);
  assert.equal(summary("v2").metrics.conversionRate, null);
  const moved = byResume([{ ...links[0], resumeId: "v2" }], events, "2026-01-02");
  assert.equal(moved("v1").metrics.offers, 0);
  assert.equal(moved("v2").metrics.offers, 1);
});
