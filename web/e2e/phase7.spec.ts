import type { Page } from "@playwright/test";
import { test, expect, cleanup } from "./fixtures";
import { target } from "./target";

test.describe("Phase 7", () => {
  test.skip(!target, "Requires dedicated local Supabase accounts. See e2e/README.md.");

  function pdf(withText = false) {
    let body = "%PDF-1.7\n";
    const stream = "BT /F1 18 Tf 20 700 Td (Salesforce Apex LWC SOQL) Tj ET";
    const offsets = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      withText ? "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>" : "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>",
      ...(withText ? ["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream"] : []),
    ].map((content, index) => {
      const offset = body.length;
      body += (index + 1) + " 0 obj\n" + content + "\nendobj\n";
      return String(offset).padStart(10, "0") + " 00000 n \n";
    });
    const start = body.length;
    return Buffer.from(body + "xref\n0 " + (offsets.length + 1) + "\n0000000000 65535 f \n" + offsets.join("") +
      "trailer\n<< /Root 1 0 R /Size " + (offsets.length + 1) + " >>\nstartxref\n" + start + "\n%%EOF\n");
  }

  const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
  const card = (page: Page, name: string, version = 1) =>
    page.locator("article").filter({ hasText: name + " · v" + version });
  const dialog = (page: Page) => page.getByRole("dialog");
  const selector = (page: Page) => dialog(page).getByLabel("Résumé version", { exact: true })

  async function upload(page: Page, name: string, version = 1, content = pdf()) {
    if (version === 1) {
      await button(page, "Upload résumé").click();
      await dialog(page).getByLabel("Name").fill(name);
    } else {
      await card(page, name, version - 1).getByRole("button", { name: "New version" }).click();
    }
    await dialog(page).locator("input[type=file]").setInputFiles({ name: "sample.pdf", mimeType: "application/pdf", buffer: content });
    await button(page, "Upload").click();
  }

  async function library(page: Page) {
    await page.goto("/dashboard/resumes");
    await expect(button(page, "Upload résumé")).toBeVisible();
  }

  async function add(page: Page, name: string, role = name) {
    await page.goto("/dashboard/applications");
    await button(page, "Add application").click();
    await dialog(page).getByRole("textbox", { name: "Company *", exact: true }).fill(name);
    await dialog(page).getByRole("textbox", { name: "Job role *", exact: true }).fill(role);
    await expect(selector(page)).toBeEnabled();
  }

  async function save(page: Page) {
    await button(page, "Save application").click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByText("Application saved.", { exact: true })).toBeVisible();
  }

  async function edit(page: Page, role: string) {
    await page.getByRole("searchbox", { name: "Search by company or role" }).fill(role);
    const row = page.getByRole("row").filter({ hasText: role });
    await row.getByRole("button", { name: /^Actions for / }).click();
    await row.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(selector(page)).toBeEnabled();
  }

  test("extracts résumé skills only after consent and saves an editable local profile", async ({ page, fixture }) => {
    await library(page);
    await upload(page, fixture.name, 1, pdf(true));
    await expect(card(page, fixture.name)).toBeVisible();
    await page.goto("/dashboard/discover#recommendation-profile");
    const profile = page.getByRole("region", { name: "Recommendation profile" });
    const extract = profile.getByRole("button", { name: "Extract suggested skills" });
    const skills = profile.getByRole("textbox", { name: "Confirmed skills (comma-separated)" });
    await profile.getByRole("combobox", { name: "Résumé version" }).selectOption({ label: fixture.name + " · v1" });
    await expect(extract).toBeDisabled();
    await profile.getByRole("checkbox").check();
    await extract.click();
    await expect(skills).toHaveValue(/Apex/, { timeout: 30000 });
    await expect(skills).toHaveValue(/LWC/);
    await skills.fill("Apex, LWC, SOQL, JavaScript");
    await profile.getByRole("textbox", { name: "Preferred role" }).fill("Salesforce Developer");
    await profile.getByRole("button", { name: "Save recommendation profile" }).click();
    await page.reload();
    await expect(skills).toHaveValue("Apex, LWC, SOQL, JavaScript");
    await expect(profile.getByRole("textbox", { name: "Preferred role" })).toHaveValue("Salesforce Developer");
    await profile.getByRole("button", { name: "Clear profile" }).click();
    await expect(skills).toHaveValue("");
  });

  test("rejects invalid and oversized PDFs without uploading", async ({ page, fixture }) => {
    await library(page);
    for (const bytes of [Buffer.from("not a PDF"), Buffer.alloc(5 * 1024 * 1024 + 1)]) {
      await upload(page, fixture.name, 1, bytes);
      await expect(dialog(page).getByRole("alert")).toHaveText("Choose a valid PDF up to 5 MB.");
      await button(page, "Cancel").click();
    }
    expect(fixture.paths.size).toBe(0);
    await expect(card(page, fixture.name)).toHaveCount(0);
  });

  test("uploads distinct versions, renames, previews and downloads matching content", async ({ page, fixture }) => {
    const { name } = fixture;
    await library(page);
    await upload(page, name);
    await expect(card(page, name)).toBeVisible();
    await upload(page, name, 2);
    await expect(card(page, name, 2)).toBeVisible();
    expect(fixture.paths.size).toBe(2);
    await card(page, name, 2).getByRole("button", { name: "Rename" }).click();
    await dialog(page).getByLabel("Name").fill(name + " renamed");
    await button(page, "Save name").click();
    const renamed = card(page, name + " renamed", 2);
    await expect(renamed).toBeVisible();
    await expect(card(page, name)).toBeVisible();
    const preview = await renamed.getByRole("link", { name: "Preview" }).getAttribute("href");
    const response = await page.request.get(preview!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/pdf");
    expect((await response.body()).equals(pdf())).toBe(true);
    const pending = page.waitForEvent("download");
    await renamed.getByRole("link", { name: "Download" }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe("resume.pdf");
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    expect(Buffer.concat(chunks).equals(pdf())).toBe(true);
  });

  test("switches defaults, preserves both links, switches and unlinks a résumé", async ({ page, fixture }) => {
    const { name, account: { db, owner } } = fixture;
    // This single journey performs two uploads, multiple saves and library reloads.
    test.setTimeout(150_000);
    const previous = await db.from("resumes").select("id").match({ user_id: owner, is_default: true }).maybeSingle();
    expect(previous.error).toBeNull();
    expect(previous.data).toBeNull();
    const contact = await db.rpc("create_recruiter", { p_company: name, p_name: name, p_request_id: crypto.randomUUID() });
    expect(contact.error).toBeNull();
    await library(page);
    await upload(page, name);
    await expect(card(page, name)).toBeVisible();
    await upload(page, name, 2);
    await card(page, name).getByRole("button", { name: "Set as default" }).click();
    await expect(card(page, name).getByRole("button", { name: "Unset default" })).toBeVisible();
    await add(page, name);
    await expect(selector(page).locator("option:checked")).toHaveText(name + " · v1 · Default");
    await dialog(page).getByRole("combobox", { name: /^Recruiter/ }).selectOption({ label: name });
    await save(page);
    await library(page);
    await expect(card(page, name).getByRole("button", { name: "Delete" })).toBeDisabled();
    const linked = await db.from("resumes").select("id").match({ user_id: owner, name, version: 1 }).single();
    expect(linked.error).toBeNull();
    const blocked = await db.from("resumes").update({ deleting: true, is_default: false })
      .match({ id: linked.data!.id, user_id: owner });
    expect(blocked.error?.code).toBe("23503");
    await card(page, name, 2).getByRole("button", { name: "Set as default" }).click();
    await expect(card(page, name, 2).getByRole("button", { name: "Unset default" })).toBeVisible();
    await expect(button(page, "Unset default")).toHaveCount(1);
    await add(page, name, name + " second");
    await expect(selector(page).locator("option:checked")).toHaveText(name + " · v2 · Default");
    await button(page, "Cancel").click();
    await edit(page, name);
    await expect(selector(page).locator("option:checked")).toHaveText(name + " · v1");
    await dialog(page).getByRole("textbox", { name: "Notes", exact: true }).fill("Unrelated edit");
    await save(page);
    await edit(page, name);
    await expect(dialog(page).getByRole("combobox", { name: /^Recruiter/ })).toHaveValue(contact.data!);
    await expect(selector(page).locator("option:checked")).toHaveText(name + " · v1");
    await dialog(page).getByLabel("Search résumé versions").fill(name + " v2");
    await selector(page).selectOption({ label: name + " · v2 · Default" });
    await save(page);
    await edit(page, name);
    await expect(selector(page).locator("option:checked")).toHaveText(name + " · v2 · Default");
    await selector(page).selectOption("");
    await save(page);
    await edit(page, name);
    await expect(selector(page)).toHaveValue("");
    await expect(dialog(page).getByRole("combobox", { name: /^Recruiter/ })).toHaveValue(contact.data!);
    await button(page, "Cancel").click();
    await library(page);
    await card(page, name, 2).getByRole("button", { name: "Unset default" }).click();
    await expect(button(page, "Unset default")).toHaveCount(0);
    await expect(card(page, name).getByRole("button", { name: "Delete" })).toBeEnabled();
  });

  test("reports distinct history milestones and opens linked application details", async ({ page, fixture }) => {
    const { name, account: { db, owner } } = fixture;
    await library(page);
    await upload(page, name);
    await expect(card(page, name)).toBeVisible();
    const resume = await db.from("resumes").select("id").match({ user_id: owner, name }).single();
    expect(resume.error).toBeNull();
    for (const role of [name, name + " second"]) {
      const app = await db.rpc("save_application_with_resume", {
        p_company: name, p_role: role, p_status: "applied", p_work_mode: "remote",
        p_date: "2025-01-01", p_request_id: crypto.randomUUID(), p_resume_id: resume.data!.id,
      });
      expect(app.error).toBeNull();
      if (role === name) {
        for (const status of ["interview", "screening", "interview", "offer", "withdrawn"] as const) {
          const result = await db.from("applications").update({ status }).match({ id: app.data, user_id: owner });
          expect(result.error).toBeNull();
        }
      }
    }
    await page.reload();
    const version = card(page, name);
    await version.getByText("Applications and analytics").click();
    await expect(version.locator("dd")).toHaveText(["2", "1", "1", "1", "50%", "100%"]);
    await expect(version.getByText("Withdrawn", { exact: true })).toBeVisible();
    await version.getByRole("link", { name: name + " · " + name, exact: true }).click();
    await expect(dialog(page).getByText("Linked résumé")).toBeVisible();
    await expect(dialog(page).getByText(name + " · v1")).toBeVisible();
    await expect(dialog(page).getByRole("link", { name: "Preview" })).toBeVisible();
    await expect(dialog(page).getByRole("link", { name: "Download" })).toBeVisible();
  });

  test("isolates library, signed files and links across accounts", async ({ page, browser, accounts, fixture }) => {
    await library(page);
    await upload(page, fixture.name);
    const link = card(page, fixture.name).getByRole("link", { name: "Preview" });
    const href = await link.getAttribute("href");
    const other = await browser.newContext({ storageState: accounts[1].state });
    try {
      const second = await other.newPage();
      await library(second);
      await expect(card(second, fixture.name)).toHaveCount(0);
      expect((await second.request.get(href!, { maxRedirects: 0 })).status()).toBe(404);
      const id = new URL(href!, page.url()).searchParams.get("id");
      const result = await accounts[1].db.from("resumes").select("id").eq("id", id!);
      expect(result.error).toBeNull();
      expect(result.data).toEqual([]);
      const foreign = await accounts[1].db.rpc("set_default_resume", { p_id: id!, p_enabled: true });
      expect(foreign.error?.code).toBe("23503");
      const linkAttempt = await accounts[1].db.rpc("save_application_with_resume", {
        p_company: fixture.name, p_role: fixture.name, p_status: "applied", p_work_mode: "remote",
        p_date: "2025-01-01", p_request_id: crypto.randomUUID(), p_resume_id: id!,
      });
      if (!linkAttempt.error) await cleanup({ account: accounts[1], name: fixture.name, paths: new Set() });
      expect(linkAttempt.error?.code).toBe("23503");
    } finally {
      await other.close();
    }
  });

  test("mobile résumé library and upload form fit the viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await library(page);
    await button(page, "Upload résumé").click();
    await expect(dialog(page).locator("input[type=file]")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await dialog(page).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
});
