import { expect, test } from "./fixtures";
import { target } from "./target";

test.skip(!target, "Requires isolated local Supabase.");

test("legacy USD survives an edit and is explicitly replaced by INR", async ({ page, fixture }) => {
  const { name, account: { db } } = fixture;
  const result = await db.rpc("save_application_with_source", {
    p_company: name, p_role: name, p_date: "2025-01-01", p_status: "applied", p_work_mode: "remote",
    p_request_id: crypto.randomUUID(), p_salary_min: 60000,
  });
  expect(result.error).toBeNull();
  const url = "/dashboard/applications?application=" + result.data;
  const modal = page.getByRole("dialog");
  const edit = async () => {
    await page.goto(url);
    await expect(modal).toContainText("USD");
    await expect(modal).toContainText("$60,000");
    await modal.getByRole("button", { name: "Edit application" }).click();
  };
  const save = async () => {
    await modal.getByRole("button", { name: "Save application" }).click();
    await expect(modal).toHaveCount(0);
    await expect(page).toHaveURL(/\/dashboard\/applications$/);
  };
  await edit();
  await save();
  await edit();
  await modal.getByRole("button", { name: "Replace with INR" }).click();
  const salary = modal.getByLabel("Minimum salary (₹)");
  await expect(salary).toHaveValue("");
  await salary.fill("600000");
  await expect(modal).toContainText("₹6,00,000");
  await save();
  await page.goto(url);
  await expect(modal).toContainText("₹6,00,000");
  const response = await page.request.get("/dashboard/settings/export?kind=workspace");
  expect((await response.json()).applications).toContainEqual(expect.objectContaining({
    id: result.data, salary_min_usd: null, salary_min_inr: 600000,
  }));
});

test("empty application workspace", async ({ page, accounts }, info) => {
  await page.context().clearCookies();
  await page.context().addCookies(accounts[1].state.cookies);
  await page.goto("/dashboard/applications");
  await expect(page.getByText(/^0 of 0 applications$/)).toBeVisible();
  await expect(page.getByText(/No applications yet/)).toBeVisible();
  // Screenshot must not inject caret styles into a still-hydrating tree.
  await expect(page.getByRole("button", { name: "Search workspace" })).toBeEnabled();
  await page.screenshot({ path: info.outputPath("empty.png"), caret: "initial" });
});

test("workspace layout across breakpoints and themes", async ({ page, fixture }, info) => {
  const { name, account: { db } } = fixture;
  const result = await db.rpc("save_application_inr", {
    p_company: name, p_role: name, p_date: "2025-01-01", p_status: "applied", p_work_mode: "remote",
    p_request_id: crypto.randomUUID(), p_salary_min: 600000,
  });
  expect(result.error).toBeNull();
  for (const path of ["dashboard", "dashboard/applications", "dashboard/analytics?range=all"]) {
    await page.goto("/" + path);
    await expect(page.getByRole("button", { name: "Search workspace" })).toBeEnabled();
    await expect(page.locator("main").getByText(name, { exact: false }).filter({ visible: true }).first()).toBeVisible();
    if (path === "dashboard") await expect(page.locator('main [class*="animate-pulse"]')).toHaveCount(0);
    const theme = page.getByRole("button", { name: "Toggle dark mode" });
    for (const mode of ["light", "dark"]) {
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
      for (const width of [360, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (path === "dashboard/applications" && width >= 1024) {
          const table = page.getByRole("region", { name: "Applications table" });
          await expect(table).toBeVisible();
          expect(await table.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
        }
        if (width === 360 || width === 1440 || mode === "light") {
          await page.screenshot({ path: info.outputPath(path.split("/").pop()!.split("?")[0] + "-" + mode + width + ".png") });
        }
      }
      await theme.click();
    }
  }
});
