import { test } from "./diagnostics";
import { expect } from "@playwright/test";

test("mobile workspace navigation and cards fit the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo/applications");
  await expect(page.getByRole("heading", { name: "Applications", exact: true })).toBeVisible();
  await expect(page.locator("article").first()).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Pipeline" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("anonymous résumé requests require sign-in", async ({ page }) => {
  await page.goto("/dashboard/resumes");
  await expect(page).toHaveURL(/\/login\?/);
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
});

test("small phones can edit applications and jump between pipeline stages", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 620 });
  await page.goto("/demo/applications");
  await page.getByRole("button", { name: "Add application" }).click();
  const editor = page.getByRole("dialog", { name: "Add application" });
  await expect(editor).toBeVisible();
  await expect(editor.getByLabel(/salary|template/i)).toHaveCount(0);
  expect(await editor.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const save = editor.getByRole("button", { name: "Save application" });
  await expect(save).toBeInViewport({ ratio: 1 });
  await editor.getByLabel("Company *").fill("Sample company");
  await editor.getByLabel("Job role *").fill("Mobile developer");
  await editor.getByLabel("Notes").fill("Test on a small screen");
  await save.click();
  await expect(editor).toHaveCount(0);
  await page.getByRole("navigation", { name: "Quick navigation" }).getByRole("link", { name: "Pipeline" }).click();
  await page.getByLabel("Jump to stage").selectOption("Offer");
  const offer = page.getByRole("region", { name: "Offer stage" });
  await expect.poll(() => offer.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth;
  })).toBe(true);
});
