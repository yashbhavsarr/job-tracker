import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { target } from "./target";

const bell = (page: Page) => page.getByRole("button", { name: /^Notifications, .* unread$/ });
const card = (page: Page, name: string) => page.locator("article").filter({ hasText: name });

test.describe("Phase 8 reminders", () => {
  test.skip(!target, "Requires isolated Supabase accounts. See e2e/README.md.");

  test("badge, unread view, snooze, dismissal and account isolation", async ({ page, fixture, accounts, browser }) => {
    const { name, account: { db, owner } } = fixture;
    const task = await db.from("tasks").insert({ title: name, due_on: "2025-01-01" }).select("id").single();
    expect(task.error).toBeNull();
    const key = "task:" + task.data!.id + ":0";
    await page.goto("/dashboard/notifications");
    await expect(card(page, name)).toBeVisible();
    const before = await bell(page).getAttribute("aria-label");
    const count = Number(before!.split(" ")[1]);
    expect(count).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Unread", exact: true }).click();
    await card(page, name).getByRole("button", { name: "Mark read" }).click();
    await expect(card(page, name)).toHaveCount(0);
    await expect(bell(page)).toHaveAccessibleName("Notifications, " + (count - 1) + " unread");
    await page.getByRole("button", { name: "All", exact: true }).click();
    await card(page, name).getByRole("button", { name: "Mark unread" }).click();
    await expect(bell(page)).toHaveAccessibleName(before!);
    await card(page, name).getByLabel("Snooze").selectOption("3");
    await expect(card(page, name)).toHaveCount(0);
    const state = await db.from("reminder_state").select("snoozed_until").eq("occurrence_key", key).single();
    expect(Date.parse(state.data!.snoozed_until!)).toBeGreaterThan(Date.now());
    const other = accounts[1];
    expect((await other.db.from("reminder_state").select("occurrence_key").eq("occurrence_key", key)).data).toEqual([]);
    expect((await other.db.from("reminder_state").insert({ user_id: owner, occurrence_key: key })).error).not.toBeNull();
    const context = await browser.newContext({ storageState: other.state });
    try {
      const second = await context.newPage();
      await second.goto("/dashboard/notifications");
      await expect(bell(second)).toBeVisible();
      await expect(card(second, name)).toHaveCount(0);
    } finally {
      await context.close();
    }
    expect((await db.from("reminder_state").update({ snoozed_until: null }).eq("occurrence_key", key)).error).toBeNull();
    await page.reload();
    await card(page, name).getByRole("button", { name: "Dismiss" }).click();
    await expect(card(page, name)).toHaveCount(0);
    await page.reload();
    await expect(bell(page)).toHaveAccessibleName("Notifications, " + (count - 1) + " unread");
    await expect(card(page, name)).toHaveCount(0);
  });

  test("preferences and quick follow-up creation", async ({ page, fixture }) => {
    const { name, account: { db, owner } } = fixture;
    const original = await db.from("user_settings").select("reminder_categories, follow_up_days, stale_days")
      .eq("user_id", owner).single();
    expect(original.error).toBeNull();
    const app = await db.rpc("save_application", {
      p_company: name, p_role: name, p_date: "2025-01-01", p_status: "applied", p_work_mode: "remote",
      p_request_id: crypto.randomUUID(),
    });
    expect(app.error).toBeNull();
    try {
      await page.goto("/dashboard/settings");
      await page.getByRole("button", { name: "Restore defaults" }).click();
      await expect(page.getByText("Reminder preferences saved.")).toBeVisible();
      await page.getByLabel("Stale application").uncheck();
      await page.getByLabel("Application follow-up").uncheck();
      await page.getByRole("button", { name: "Save reminders" }).click();
      await expect(page.getByText("Reminder preferences saved.")).toBeVisible();
      await page.goto("/dashboard/notifications");
      await expect(bell(page)).toBeVisible();
      await expect(card(page, name)).toHaveCount(0);
      await page.goto("/dashboard/settings");
      await page.getByLabel("Application follow-up").check();
      await page.getByRole("button", { name: "Save reminders" }).click();
      await expect(page.getByText("Reminder preferences saved.")).toBeVisible();
      await page.goto("/dashboard/notifications");
      await expect(card(page, name)).toBeVisible();
      await card(page, name).getByRole("button", { name: "Create follow-up task" }).click();
      const form = page.getByRole("dialog", { name: "Add task" });
      await expect(form.getByLabel("Linked application")).toHaveValue(app.data!);
      await expect(form.getByLabel("Category")).toHaveValue("follow-up");
      await form.getByLabel("Title").fill(name);
      await form.getByRole("button", { name: "Save task" }).click();
      await expect(card(page, name)).toHaveCount(0);
      const rows = await db.from("tasks").select("id").match({ user_id: owner, application_id: app.data, category: "follow-up" });
      expect(rows.data).toHaveLength(1);
    } finally {
      expect((await db.from("user_settings").update(original.data!).eq("user_id", owner)).error).toBeNull();
    }
  });
});
