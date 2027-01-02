import { test } from "./diagnostics";
import { expect, type Page, type Locator } from "@playwright/test";
import { signIn, test as local } from "./fixtures";
import { target } from "./target";
import { dateKey, shift } from "../src/features/applications/fields";

const button = (root: Page | Locator, name: string) => root.getByRole("button", { name, exact: true });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const field = (root: Page | Locator, name: string) => root.getByLabel(name, { exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test("landing, themes and account forms across viewport sizes", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Get started free" })).toHaveAttribute("href", "/register");
  await expect(page.getByRole("link", { name: "Explore live demo" })).toHaveAttribute("href", "/demo");
  for (const width of [360, 390, 430, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    await fits(page);
  }
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await button(page, "Toggle dark mode").click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await button(page, "Toggle dark mode").click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await expect(heading(page, "Log in")).toBeVisible();
  await field(page, "Password").fill("sample");
  await button(page, "Show password").click();
  await expect(field(page, "Password")).toHaveAttribute("type", "text");
  await button(page, "Hide password").click();
  await expect(field(page, "Password")).toHaveAttribute("type", "password");
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await field(page, "New password").fill("short");
  await field(page, "New password").blur();
  await expect(page.getByText("Use at least 12 characters.")).toBeVisible();
  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(heading(page, "Recover your password")).toBeVisible();
});

test("demo changes stay in memory and never enter an authenticated workspace", async ({ page }) => {
  await page.goto("/demo");
  await expect(heading(page, "Overview")).toBeVisible();
  await page.getByRole("link", { name: "Manage applications" }).click();
  await button(page, "Add application").click();
  const form = dialog(page, "Add application");
  const name = "Demo-" + crypto.randomUUID();
  await field(form, "Company *").fill(name);
  await field(form, "Job role *").fill(name);
  await button(form, "Save application").click();
  await expect(button(page, name)).toBeVisible();
  await page.reload();
  await expect(heading(page, "Applications")).toBeVisible();
  await expect(button(page, name)).toHaveCount(0);
});

local.describe("Private workspace regression", () => {
  local.skip(!target, "Requires the dedicated local Supabase accounts.");

  local.describe("Independent session", () => {
    local.use({ storageState: async ({}, provide) => provide((await signIn(0)).state) });
    local("sign-out clears dashboard access", async ({ page }) => {
      await page.goto("/dashboard");
      await expect(button(page, "Search workspace")).toBeEnabled();
      await button(page, "Account menu").click();
      await button(page, "Log out").click();
      await expect(heading(page, "Log in")).toBeVisible();
      await page.goto("/dashboard/settings");
      await expect(page).toHaveURL(/\/login\?/);
    });
  });

  local("quick import reviews pasted details before creating a saved application", async ({ page, accounts, fixture }) => {
    const { name, account: { db, owner } } = fixture;
    await page.goto("/dashboard/applications");
    await button(page, "Quick import").click();
    const draft = dialog(page, "Quick import");
    await field(draft, "Job posting text").fill("Company: " + name + "\nJob title: " + name + "\nLocation: Ahmedabad");
    const posting = "https://www.linkedin.com/jobs/view/" + Date.now().toString() + Math.floor(Math.random() * 1000000).toString().padStart(6, "0");
    await field(draft, "Job link (optional)").fill(posting);
    await expect(button(draft, "Fetch job details")).toBeDisabled();
    await expect(draft.getByText(/LinkedIn supports link capture only/)).toBeVisible();
    await field(draft, "Location").fill("Gandhinagar");
    await expect(field(draft, "Company *")).toHaveValue("");
    await button(draft, "Fill application details").click();
    await expect(field(draft, "Company *")).toHaveValue(name);
    await expect(field(draft, "Location")).toHaveValue("Gandhinagar");
    await expect(field(draft, "Job role *")).toHaveValue(name);
    await expect(field(draft, "Posting URL")).toHaveValue(posting);
    await expect(draft.getByRole("combobox", { name: "Work mode", exact: true })).toHaveValue("");
    await expect(draft.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("Saved");
    await expect(draft.getByRole("combobox", { name: "Source", exact: true })).toHaveValue("LinkedIn");
    expect((await db.from("applications").select("id").match({ user_id: owner, role: name })).data).toEqual([]);
    await draft.getByRole("combobox", { name: "Work mode", exact: true }).selectOption("Hybrid");
    await button(draft, "Save application").click();
    await expect(draft).toHaveCount(0);
    const row = await db.from("applications").select("id,status,source").match({ user_id: owner, role: name }).single();
    expect(row.error).toBeNull();
    expect(row.data).toMatchObject({ status: "saved", source: "LinkedIn" });
    expect((await accounts[1].db.from("applications").select("id").eq("id", row.data!.id)).data).toEqual([]);
  });

  local("browser capture requires explicit review and save", async ({ page, fixture }) => {
    const { name, account: { db, owner } } = fixture;
    const posting = "https://www.linkedin.com/jobs/view/" + Date.now().toString() + Math.floor(Math.random() * 1000000).toString().padStart(6, "0");
    await page.addInitScript(({ name, posting }) => {
      const captureId = "12345678-1234-1234-1234-123456789abc";
      let pending = true;
      window.addEventListener("message", event => {
        if (event.source !== window || event.origin !== location.origin || !event.data) return;
        if (event.data.type === "JOBTRACK_BROWSER_CAPTURE_ACK" && event.data.captureId === captureId) pending = false;
        if (event.data.type === "JOBTRACK_BROWSER_CAPTURE_REQUEST" && pending) {
          window.postMessage({ type: "JOBTRACK_BROWSER_CAPTURE_RESPONSE", nonce: event.data.nonce, captureId,
            payload: { url: posting, company: name, role: name, location: "Ahmedabad", mode: "", description: "Apex and LWC" } }, location.origin);
        }
      });
    }, { name, posting });
    await page.goto("/dashboard/applications?capture=1");
    const draft = dialog(page, "Quick import");
    await expect(draft.getByText("Browser capture ready")).toBeVisible();
    await expect(field(draft, "Company *")).toHaveValue("");
    expect((await db.from("applications").select("id").match({ user_id: owner, role: name })).data).toEqual([]);
    await button(draft, "Use browser capture").click();
    await expect(field(draft, "Company *")).toHaveValue(name);
    await expect(field(draft, "Job role *")).toHaveValue(name);
    await expect(field(draft, "Posting URL")).toHaveValue(posting);
    await expect(draft.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("Saved");
    await draft.getByRole("combobox", { name: "Work mode", exact: true }).selectOption("Hybrid");
    await button(draft, "Save application").click();
    await expect(draft).toHaveCount(0);
    const result = await db.from("applications").select("status,source").match({ user_id: owner, role: name }).single();
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ status: "saved", source: "LinkedIn" });
  });

  local("discover employer catalog persists locally and validates board links without fetching", async ({ page, fixture }) => {
    const { name } = fixture;
    await page.goto("/dashboard/discover#employer-boards");
    await expect(heading(page, "Discover Jobs")).toBeVisible();
    await field(page, "Employer name").fill(name);
    await field(page, "Public board URL").fill("https://example.invalid/acme");
    await button(page, "Add board").click();
    await expect(page.getByRole("alert").filter({ hasText: "public Greenhouse or Lever board URL" })).toBeVisible();
    await field(page, "Public board URL").fill("https://job-boards.greenhouse.io/" + name);
    await button(page, "Add board").click();
    const remove = button(page, "Remove board " + name);
    await expect(remove).toBeVisible();
    await page.reload();
    await expect(remove).toBeVisible();
    await expect(button(page, "Refresh jobs")).toBeEnabled();
    await remove.click();
    await expect(remove).toHaveCount(0);
    await page.reload();
    await expect(remove).toHaveCount(0);
  });

  local("duplicate posting IDs block saves and possible matches require review", async ({ page, fixture }) => {
    const { name, account: { db, owner } } = fixture;
    const postingId = Date.now().toString() + Math.floor(Math.random() * 1000000).toString().padStart(6, "0");
    const url = "https://linkedin.com/jobs/view/" + postingId;
    const original = await db.rpc("save_application_inr", {
      p_company: name, p_role: name, p_status: "saved", p_work_mode: "remote",
      p_date: dateKey(new Date()), p_request_id: crypto.randomUUID(), p_url: url,
    });
    expect(original.error).toBeNull();
    await page.goto("/dashboard/applications");
    await button(page, "Add application").click();
    const form = dialog(page, "Add application");
    await field(form, "Company *").fill(name);
    await field(form, "Job role *").fill(name);
    const warning = form.getByRole("region", { name: "Potential duplicate applications" });
    await expect(warning).toContainText("Possible duplicate application");
    await expect(button(form, "Save application")).toBeDisabled();
    await warning.getByRole("checkbox", { name: "This is a separate application" }).check();
    await expect(button(form, "Save application")).toBeEnabled();
    await field(form, "Posting URL").fill(url + "?tracking=xyz");
    await expect(warning).toContainText("This posting is already tracked.");
    await expect(button(form, "Save application")).toBeDisabled();
    await expect(warning.getByRole("link")).toHaveAttribute("href", "/dashboard/applications?application=" + original.data);
    const duplicate = await db.rpc("save_application_inr", {
      p_company: name, p_role: name + " second", p_status: "saved", p_work_mode: "remote",
      p_date: dateKey(new Date()), p_request_id: crypto.randomUUID(), p_url: url + "?tracking=xyz",
    });
    expect(duplicate.error?.code).toBe("23505");
    expect((await db.from("applications").select("id").match({ user_id: owner, role: name })).data).toHaveLength(1);
    await field(form, "Posting URL").fill("https://example.com/careers");
    await field(form, "Job role *").fill(name + " second");
    await expect(warning).toHaveCount(0);
    await button(form, "Save application").click();
    await expect(form).toHaveCount(0);
  });

  local("application CRUD, filters, pipeline, history and account isolation", async ({ page, accounts, fixture }) => {
    const { name, account: { db, owner } } = fixture;
    await page.goto("/dashboard/applications");
    await button(page, "Add application").click();
    const form = dialog(page, "Add application");
    await field(form, "Company *").fill(name);
    await field(form, "Job role *").fill(name);
    await button(form, "Save application").click();
    await expect(form).toHaveCount(0);
    const row = await db.from("applications").select("id").match({ user_id: owner, role: name }).single();
    expect(row.error).toBeNull();
    const id = row.data!.id;
    const other = accounts[1].db;
    expect((await other.from("applications").update({ status: "offer" }).eq("id", id).select("id")).data).toEqual([]);
    expect((await other.from("application_status_history").select("id").eq("application_id", id)).data).toEqual([]);
    await page.setViewportSize({ width: 1600, height: 950 });
    await page.goto("/dashboard/pipeline");
    const status = page.getByRole("combobox", { name: "Status for " + name + " at " + name, exact: true });
    const drag = button(page, "Drag " + name);
    const column = page.locator("section").filter({ has: page.getByRole("heading", { name: /^Screening/ }) });
    await drag.scrollIntoViewIfNeeded();
    const start = await drag.boundingBox();
    const end = await column.boundingBox();
    expect(start && end).toBeTruthy();
    await page.mouse.move(start!.x + start!.width / 2, start!.y + start!.height / 2);
    await page.mouse.down();
    await page.mouse.move(end!.x + 40, end!.y + 70, { steps: 12 });
    await page.mouse.up();
    await expect(status).toHaveValue("Screening");
    await expect(status).toBeEnabled();
    await status.selectOption("Interview");
    await expect(status).toHaveValue("Interview");
    await expect(status).toBeEnabled();
    await page.reload();
    await expect(status).toHaveValue("Interview");
    await button(page, "View " + name + " at " + name).click();
    const details = dialog(page, name);
    await expect(details).toContainText("Applied → Screening");
    await expect(details).toContainText("Screening → Interview");
    await button(details, "Edit application").click();
    const edit = dialog(page, "Edit application");
    await field(edit, "Location").fill("London");
    await button(edit, "Save application").click();
    await expect(edit).toHaveCount(0);
    await page.goto("/dashboard/applications");
    await page.getByRole("searchbox", { name: "Search by company or role" }).fill(name);
    await page.getByRole("combobox", { name: "Location", exact: true }).selectOption("London");
    await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Interview");
    await expect(button(page, name)).toBeVisible();
    await button(page, name).click();
    await button(details, "Delete").click();
    await button(dialog(page, "Delete application?"), "Delete").click();
    await expect(button(page, name)).toHaveCount(0);
    expect((await db.from("applications").select("id").eq("id", id)).data).toEqual([]);
  });

  local("schedule, reschedule, cancel and delete an interview", async ({ page, fixture }) => {
    const { name, account: { db } } = fixture;
    const app = await db.rpc("save_application", {
      p_company: name, p_role: name, p_status: "applied", p_work_mode: "remote",
      p_date: shift(dateKey(new Date()), -1), p_request_id: crypto.randomUUID(),
    });
    expect(app.error).toBeNull();
    await page.goto("/dashboard/applications?application=" + app.data);
    await button(dialog(page, name), "Schedule interview").click();
    const schedule = dialog(page, "Schedule interview");
    const day = shift(dateKey(new Date()), 3);
    await field(schedule, "Interview round").fill(name);
    await field(schedule, "Date").fill(day);
    await button(schedule, "Schedule interview").click();
    await expect(schedule).toHaveCount(0);
    await page.goto("/dashboard/interviews");
    const card = page.locator("article").filter({ has: button(page, "View " + name + " at " + name) });
    await button(card, "Edit or reschedule " + name + " at " + name).click();
    const edit = dialog(page, "Edit or reschedule interview");
    await field(edit, "Date").fill(shift(day, 1));
    await button(edit, "Save changes").click();
    await expect(edit).toHaveCount(0);
    await expect(card.locator("time")).toHaveAttribute("datetime", shift(day, 1));
    await button(card, "Cancel " + name + " at " + name).click();
    await button(dialog(page, "Cancel interview?"), "Cancel interview").click();
    await expect(card).toContainText("cancelled");
    await button(card, "Delete " + name + " at " + name).click();
    await button(dialog(page, "Delete interview?"), "Delete").click();
    await expect(card).toHaveCount(0);
    expect((await db.from("applications").select("status").eq("id", app.data!).single()).data?.status).toBe("applied");
  });

  local("recruiter directory CRUD and isolation", async ({ page, fixture, accounts }) => {
    const { name, account: { db } } = fixture;
    await page.goto("/dashboard/recruiters");
    await button(page, "Add recruiter").click();
    const form = dialog(page, "Add recruiter");
    await field(form, "Name").fill(name);
    await form.getByRole("combobox", { name: /^Company/ }).fill(name);
    await button(form, "Save recruiter").click();
    await expect(form).toHaveCount(0);
    const record = await db.from("recruiters").select("id").eq("name", name).single();
    expect(record.error).toBeNull();
    expect((await accounts[1].db.from("recruiters").select("id").eq("id", record.data!.id)).data).toEqual([]);
    await button(page, name).click();
    await button(dialog(page, name), "Edit recruiter").click();
    const edit = dialog(page, "Edit recruiter");
    await field(edit, "Personal notes").fill("Contact next week");
    await button(edit, "Save recruiter").click();
    await expect(edit).toHaveCount(0);
    await button(page, name).click();
    await expect(dialog(page, name)).toContainText("Contact next week");
    await button(dialog(page, name), "Close").click();
    await button(page, "delete " + name).click();
    await button(dialog(page, "Delete recruiter?"), "Delete").click();
    await expect(button(page, name)).toHaveCount(0);
    expect((await db.from("companies").select("id").eq("name", name).single()).error).toBeNull();
  });

  local("calendar leap-day navigation and goal persistence", async ({ page, accounts }) => {
    await page.goto("/dashboard/calendar?month=2024-01&date=2024-01-31");
    await page.getByRole("button", { name: /^Choose month and year/ }).click();
    const picker = dialog(page, "Choose month and year");
    await field(picker, "Year").fill("2024");
    await picker.getByRole("combobox", { name: /^Month/ }).selectOption("02");
    await button(picker, "Go to month").click();
    await expect(page).toHaveURL(/date=2024-02-29/);
    await button(page, "Next month").click();
    await expect(page).toHaveURL(/month=2024-03/);
    await button(page, "Today").click();
    await expect(page).toHaveURL(new RegExp("date=" + dateKey(new Date())));
    const { db, owner } = accounts[0];
    const original = await db.from("user_settings").select("weekly_goal").eq("user_id", owner).single();
    expect(original.error).toBeNull();
    const goal = original.data!.weekly_goal === 12 ? 13 : 12;
    try {
      await page.goto("/dashboard/settings");
      await field(page, "Weekly application goal").fill(String(goal));
      await button(page, "Save goal").click();
      await expect(page.getByText("Changes saved.", { exact: true })).toBeVisible();
      await page.goto("/dashboard");
      await expect(page.getByRole("progressbar", { name: "Weekly application goal" })).toHaveAttribute("max", String(goal));
    } finally {
      expect((await db.from("user_settings").update(original.data!).eq("user_id", owner)).error).toBeNull();
    }
  });

  local("mobile dashboard and search in both themes, demo isolation", async ({ page, fixture }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/dashboard");
    await expect(button(page, "Search workspace")).toBeEnabled();
    await fits(page);
    await button(page, "Toggle dark mode").click();
    await page.keyboard.press("Meta+k");
    await expect(dialog(page, "Search workspace")).toBeVisible();
    await fits(page);
    await page.keyboard.press("Escape");
    await expect(button(page, "Search workspace")).toBeFocused();
    await page.goto("/dashboard/analytics");
    await expect(heading(page, "Analytics")).toBeVisible();
    await fits(page);
    await button(page, "Toggle dark mode").click();
    await page.goto("/demo/applications");
    await button(page, "Add application").click();
    const form = dialog(page, "Add application");
    await field(form, "Company *").fill(fixture.name);
    await field(form, "Job role *").fill(fixture.name);
    await button(form, "Save application").click();
    await expect(page.locator("article").filter({ hasText: fixture.name })).toBeVisible();
    expect((await fixture.account.db.from("applications").select("id").eq("role", fixture.name)).data).toEqual([]);
  });
});
