import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { load } from "./load-ts.mjs";

const { salaryRange, readableDay } = load("features/applications/salary");
const { applicationPage } = load("features/applications/filtering");
const { applicationFields } = load("features/applications/validation", {
  zod: { z }, "@/types/application": load("types/application"),
});
const base = { ...load("features/applications/fields").blankApplication("2024-02-29"), company: "Example", role: "Designer" };

test("Indian grouping, decimals, zero and legacy USD remain distinct", () => {
  assert.equal(salaryRange("600000", "1200000.25"), "₹6,00,000 – ₹12,00,000.25");
  assert.equal(salaryRange("0", ""), "From ₹0");
  assert.equal(salaryRange("", "600000", "USD"), "Up to $600,000");
  assert.equal(salaryRange("", ""), "");
  assert.equal(readableDay("2024-02-29"), "29 Feb 2024");
});

test("validated ranges and currency filters never mix amounts", () => {
  const fields = { ...base, currency: "INR", salaryMin: "600000", salaryMax: "800000" };
  assert.ok(applicationFields.safeParse(fields).success);
  for (const patch of [{ currency: "EUR" }, { salaryMin: "1.123" }, { salaryMax: "500000" }, { salaryMin: "-1" }]) {
    assert.equal(applicationFields.safeParse({ ...fields, ...patch }).success, false);
  }
  const rows = [base, fields, { ...fields, currency: "USD" }];
  assert.deepEqual(applicationPage(rows, { query: "", currency: "INR" }, "date", false, 1).items, [fields]);
});

test("posting links reject embedded credentials and unsafe protocols", () => {
  for (const url of ["https://user:pass@example.org", "javascript:alert(1)", "https://%"]) {
    assert.equal(applicationFields.safeParse({ ...base, url }).success, false);
  }
  assert.ok(applicationFields.safeParse({ ...base, url: "https://example.org/jobs?ref=abc" }).success);
});
