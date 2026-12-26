import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { target } from "./target";
import { dateKey } from "../src/features/applications/fields";
import { shiftDay } from "../src/features/interviews/calendar-dates";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const card = (page: Page, title: string) => page.locator("article").filter({ hasText: title });
const dialog = (page: Page) => page.getByRole("dialog");

async function create(page: Page, name: string, day: string) {
  await button(page, "Add task").click();
  await dialog(page).getByLabel("Title").fill(name);
  await dialog(page).getByLabel("Due date").fill(day);
  await dialog(page).getByLabel("Category").selectOption("assessment");
  await dialog(page).getByLabel("Priority").selectOption("high");
  await button(page, "Save task").click();
  await expect(dialog(page)).toHaveCount(0);
}

test.describe("Phase 8", () => {
  test.skip(!target, "Requires isolated Supabase accounts. See e2e/README.md.");

  test("standalone CRUD, filters, completion, reopening and postponement", async ({ page, fixture }) => {
    const { name } = fixture;
    const today = dateKey(new Date());
    await page.goto("/dashboard/tasks");
    await create(page, name, shiftDay(today, -1));
    await page.getByLabel("Search tasks").fill(name);
    await page.getByLabel("Priority", { exact: true }).selectOption("high");
    await page.getByLabel("Category", { exact: true }).selectOption("assessment");
    await page.getByLabel("Application filter").selectOption("none");
    await button(page, "Overdue").click();
    await expect(card(page, name)).toContainText("Overdue");
    await card(page, name).getByRole("button", { name: "Edit" }).click();
    await dialog(page).getByLabel("Title").fill(name + " edited");
    await dialog(page).getByLabel("Description").fill("Review the assignment");
    await button(page, "Save task").click();
    const task = card(page, name + " edited");
    await task.getByRole("button", { name: "Complete" }).click();
    await expect(task).toHaveCount(0);
    await button(page, "Completed").click();
    await expect(task).toContainText("Completed");
    await task.getByRole("button", { name: "Reopen" }).click();
    await button(page, "All").click();
    for (const [choice, days] of [["Tomorrow", 1], ["Next week", 7]] as const) {
      await task.getByRole("button", { name: "Postpone" }).click();
      await button(page, choice).click();
      await expect(task).toContainText(shiftDay(today, days));
    }
    await task.getByRole("button", { name: "Postpone" }).click();
    await dialog(page).getByLabel("New due date").fill(shiftDay(today, 10));
    await button(page, "Apply date").click();
    await expect(task).toContainText(shiftDay(today, 10));
    await task.getByRole("button", { name: "Delete" }).click();
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expect(task).toHaveCount(0);
  });

  test("application quick add preserves the managed follow-up and supports linking filters", async ({ page, fixture }) => {
    const { name, account: { db, owner } } = fixture;
    const app = await db.rpc("save_application", {
      p_company: name, p_role: name, p_date: "2025-01-01", p_status: "applied", p_work_mode: "remote",
      p_request_id: crypto.randomUUID(), p_follow_up: "2027-01-01",
    });
    expect(app.error).toBeNull();
    await page.goto("/dashboard/applications?application=" + app.data);
    await dialog(page).getByRole("button", { name: "Add task" }).click();
    const form = page.getByRole("dialog", { name: "Add task" });
    await expect(form.getByLabel("Linked application")).toHaveValue(app.data!);
    await form.getByLabel("Title").fill(name);
    await form.getByLabel("Category").selectOption("follow-up");
    await form.getByRole("button", { name: "Save task" }).click();
    await expect(page.getByText("Tasks · 0 of 2 completed")).toBeVisible();
    const rows = await db.from("tasks").select("title, due_on").match({ user_id: owner, application_id: app.data });
    expect(rows.data).toHaveLength(2);
    expect(rows.data?.find(task => task.title === "JobTrack · Application follow-up")?.due_on).toBe("2027-01-01");
    await page.goto("/dashboard/tasks");
    await page.getByLabel("Application filter").selectOption(app.data!);
    await expect(card(page, name).filter({ hasText: "follow-up" })).toHaveCount(2);
  });

  test("calendar details and overview quick completion stay synchronized", async ({ page, fixture }) => {
    const today = dateKey(new Date());
    await page.goto("/dashboard/tasks");
    await create(page, fixture.name, today);
    await page.goto("/dashboard/calendar?view=agenda&month=" + today.slice(0, 7) + "&date=" + today);
    await page.getByRole("button", { name: new RegExp(fixture.name) }).click();
    await expect(dialog(page)).toContainText(fixture.name);
    await page.goto("/dashboard");
    const complete = button(page, "Complete " + fixture.name);
    await complete.click();
    await expect(complete).toHaveCount(0);
    await page.getByRole("link", { name: "View all tasks" }).click();
    await button(page, "Completed").click();
    await expect(card(page, fixture.name)).toContainText("Completed");
  });

  test("other accounts cannot read or update tasks", async ({ page, accounts, fixture }) => {
    await page.goto("/dashboard/tasks");
    await create(page, fixture.name, dateKey(new Date()));
    const row = await fixture.account.db.from("tasks").select("id").eq("title", fixture.name).single();
    expect(row.error).toBeNull();
    const other = accounts[1].db;
    const read = await other.from("tasks").select("id").eq("id", row.data!.id);
    expect(read.data).toEqual([]);
    const edit = await other.from("tasks").update({ title: "Forbidden" }).eq("id", row.data!.id).select("id");
    expect(edit.data).toEqual([]);
    await expect(card(page, fixture.name)).toBeVisible();
  });
});
