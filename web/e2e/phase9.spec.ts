import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { target } from "./target";

const button = (page: Page | Locator, name: string) => page.getByRole("button", { name, exact: true });
const modal = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });

test.describe("Phase 9 productivity", () => {
  test.skip(!target, "Requires isolated Supabase accounts. See e2e/README.md.");

  test("source, analytics, command palette, exports and account isolation", async ({ page, fixture, accounts, browser }) => {
    const { name, account: { db } } = fixture;
    const app = await db.rpc("save_application_with_source", {
      p_company: name, p_role: name, p_date: "2025-01-01", p_status: "applied", p_work_mode: "remote",
      p_request_id: crypto.randomUUID(), p_source: "Naukri", p_notes: "=SUM(1,2)",
    });
    expect(app.error).toBeNull();
    await page.goto("/dashboard/analytics?range=all");
    await expect(page.getByRole("heading", { name: "Smart insights", exact: true })).toBeVisible();
    await expect(page.getByText(/^Naukri · .* submitted$/)).toBeVisible();
    await expect(page.getByText(/activity score/)).toBeVisible();
    await expect(button(page, "Search workspace")).toBeEnabled();
    await page.keyboard.press("Control+k");
    const palette = modal(page, "Search workspace");
    const search = palette.getByRole("searchbox", { name: "Search records and commands", exact: true });
    await expect(search).toBeFocused();
    await search.fill(name);
    await expect(button(palette, name + " · " + name)).toBeVisible();
    await search.press("Enter");
    await expect(palette).toHaveCount(0);
    await expect(modal(page, name)).toContainText("Naukri");
    await page.goto("/dashboard/settings");
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Applications CSV", exact: true }).click();
    expect((await download).suggestedFilename()).toBe("jobtrack-applications.csv");
    const csv = await page.request.get("/dashboard/settings/export?kind=applications");
    expect(await csv.text()).toContain('"\'=SUM(1,2)"');
    const json = await page.request.get("/dashboard/settings/export?kind=workspace");
    expect(json.ok()).toBeTruthy();
    const data = await json.json();
    expect(data.applications).toContainEqual(expect.objectContaining({ id: app.data, source: "Naukri" }));
    expect(JSON.stringify(data)).not.toContain("storage_path");
    const other = await browser.newContext({ storageState: accounts[1].state });
    try {
      const second = await other.newPage();
      await second.goto("/dashboard");
      await button(second, "Search workspace").click();
      await modal(second, "Search workspace").getByRole("searchbox", { name: "Search records and commands", exact: true }).fill(name);
      await expect(modal(second, "Search workspace").getByText("No matches.", { exact: true })).toBeVisible();
      const response = await second.request.get("/dashboard/settings/export?kind=workspace");
      expect(response.ok()).toBeTruthy();
      expect(await response.text()).not.toContain(name);
    } finally { await other.close(); }
  });

  test("template lifecycle and duplicate draft preserve only job details", async ({ page, fixture, accounts }) => {
    const { name, account: { db, owner } } = fixture;
    fixture.templates = true;
    await page.goto("/dashboard/applications");
    await button(page, "Templates").click();
    const manager = modal(page, "Templates");
    await button(manager, "New template").click();
    const template = modal(page, "New template");
    await template.getByRole("textbox", { name: "Template name", exact: true }).fill(name);
    await template.getByRole("textbox", { name: "Company", exact: true }).fill(name);
    await template.getByRole("textbox", { name: "Job role", exact: true }).fill(name);
    await template.getByRole("combobox", { name: "Source", exact: true }).selectOption("Indeed");
    await button(template, "Save template").click();
    const choice = manager.getByRole("combobox", { name: "Application template", exact: true });
    await choice.selectOption({ label: name });
    await button(manager, "Edit template").click();
    await modal(page, "Edit template").getByRole("textbox", { name: "Location", exact: true }).fill("London");
    await button(modal(page, "Edit template"), "Save template").click();
    await expect(choice).toHaveValue("");
    await choice.selectOption({ label: name });
    expect((await accounts[1].db.from("application_templates").select("name").eq("name", name)).data).toEqual([]);
    await button(manager, "Apply template").click();
    await button(modal(page, "Apply template?"), "Apply").click();
    const editor = modal(page, "Add application");
    await expect(editor.getByLabel("Application template")).toHaveCount(0);
    await expect(editor.getByRole("textbox", { name: "Location", exact: true })).toHaveValue("London");
    await editor.getByRole("textbox", { name: "Notes", exact: true }).fill("Private notes");
    await button(editor, "Save application").click();
    await expect(editor).toHaveCount(0);
    const app = await db.from("applications").select("id, source").match({ user_id: owner, role: name }).single();
    expect(app.data?.source).toBe("Indeed");
    await page.goto("/dashboard/applications?application=" + app.data!.id);
    await button(modal(page, name), "Duplicate application").click();
    await expect(editor.getByRole("textbox", { name: "Job role *", exact: true })).toHaveValue(name);
    await expect(editor.getByRole("textbox", { name: "Notes", exact: true })).toHaveValue("");
    await expect(editor.getByRole("combobox", { name: "Source", exact: true })).toHaveValue("Indeed");
    await expect(editor.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("Saved");
    await editor.getByRole("textbox", { name: "Job role *", exact: true }).fill(name + " second");
    await button(editor, "Save application").click();
    await expect(editor).toHaveCount(0);
    const copies = await db.from("applications").select("id, notes, resume_id, recruiter_id")
      .match({ user_id: owner, role: name + " second" });
    expect(copies.data).toHaveLength(1);
    expect(copies.data![0]).toMatchObject({ notes: null, resume_id: null, recruiter_id: null });
    await button(page, "Templates").click();
    await expect(choice.getByRole("option", { name, exact: true })).toHaveCount(1);
    await choice.selectOption({ label: name });
    await button(manager, "Delete template").click();
    await button(modal(page, "Delete template?"), "Delete").click();
    await expect(choice.getByRole("option", { name, exact: true })).toHaveCount(0);
  });
});
