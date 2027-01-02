import { expect, test } from "./fixtures";
import { target } from "./target";

test.describe("Phase 17 job alerts", () => {
  test.skip(!target, "Requires isolated local accounts. See e2e/README.md.");

  test("account-scoped local inbox persists settings, snooze, read and dismissal without provider requests", async ({ page, fixture, browser, accounts }) => {
    const owner = fixture.account.owner;
    const key = "jobtrack:job-alerts:v1:" + owner;
    const now = Date.now() - 60000;
    const id = "greenhouse:jobtrack-fixture:12345";
    const state = { preferences: { enabled: true, minCoverage: 50, roleOnly: true, requirePreferences: false },
      seen: [id], alerts: [{ id, board: "Greenhouse:jobtrack-fixture", company: "Synthetic employer", role: fixture.name,
        location: "Ahmedabad", score: 75, matched: 3, signals: ["Preferred role"], firstSeen: now, lastSeen: now, read: false, snoozedUntil: 0, review: false }],
      scan: { at: now, checked: 1, failed: 0, limited: 0, added: 1, dropped: 0 }, lastSuccess: now };
    await page.goto("/dashboard/discover#job-alerts");
    await page.evaluate(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), { key, state });
    await page.reload();
    const region = page.getByRole("region", { name: "Personalized job alerts" });
    await expect(region.getByRole("heading", { name: fixture.name })).toBeVisible();
    await expect(region.getByText("1 unread", { exact: true })).toBeVisible();
    await expect(region.getByRole("link", { name: "View posting" })).toHaveAttribute("href", "https://job-boards.greenhouse.io/jobtrack-fixture/jobs/12345");
    await region.getByRole("button", { name: "Snooze 1 day" }).click();
    await expect(region.getByText("No unread job alerts.")).toBeVisible();
    await page.reload();
    await region.getByRole("button", { name: "Snoozed (1)", exact: true }).click();
    await expect(region.getByRole("heading", { name: fixture.name })).toBeVisible();
    await region.getByRole("button", { name: "Unsnooze" }).click();
    await region.getByRole("button", { name: "Unread (1)", exact: true }).click();
    await region.getByRole("button", { name: "Mark all read" }).click();
    await expect(region.getByText("No unread job alerts.")).toBeVisible();
    await region.getByRole("button", { name: "All active" }).click();
    await region.getByRole("button", { name: "Dismiss" }).click();
    await expect(region.getByText("No active job alerts.")).toBeVisible();
    await region.getByText("Matching preferences", { exact: true }).click();
    await region.getByLabel("Minimum skill coverage").selectOption("75");
    await expect(region.getByLabel("Minimum skill coverage")).toHaveValue("75");
    // Preferences are committed asynchronously under a cross-tab Web Lock.
    const strongOnly = region.getByRole("checkbox", { name: "Strong profile matches only" });
    await expect(strongOnly).not.toBeChecked();
    await strongOnly.click();
    await expect(strongOnly).toBeChecked();
    await expect.poll(() => page.evaluate(key =>
      JSON.parse(localStorage.getItem(key) ?? "{}").preferences?.strongOnly, key)).toBe(true);
    await page.reload();
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "{}"), key);
    expect(saved.preferences.minCoverage).toBe(75);
    expect(saved.preferences.strongOnly).toBe(true);
    expect(saved.seen).toContain(id);
    expect(saved.alerts).toEqual([]);

    // Old persisted snapshots cannot continue to advertise stale skill scores.
    await page.evaluate(({ key, state }) => {
      const old = {...state.alerts[0]};
      const { review: _review, ...legacy } = old;
      void _review;
      localStorage.setItem(key, JSON.stringify({...state, alerts: [legacy]}));
    }, { key, state });
    await page.reload();
    await expect(region.getByText("No unread job alerts.")).toBeVisible();
    await region.getByRole("button", { name: "Review (1)", exact: true }).click();
    await expect(region.getByRole("heading", { name: fixture.name })).toBeVisible();
    await expect(region.getByText("Needs review", { exact: true })).toBeVisible();
    await expect(region.getByText("75% skill coverage", { exact: true })).toHaveCount(0);
    await region.getByRole("button", { name: "Dismiss" }).click();
    await expect(region.getByText("No alerts awaiting review.")).toBeVisible();

    // New-source snapshots remain local and use reconstructed canonical links.
    await page.evaluate(({key,state,now}) => {
      localStorage.setItem(key, JSON.stringify({...state, alerts: [
        {...state.alerts[0], id:"jooble:-123", board:"Jooble:India", role:"Indexed fixture", tier:"strong"},
        {...state.alerts[0], id:"himalayas:fixture:expired", board:"Himalayas:fixture", role:"Expired fixture", expiresAt:now}
      ]}));
    }, {key,state,now});
    await page.reload();
    await expect(region.getByRole("heading", {name:"Indexed fixture"})).toBeVisible();
    await expect(region.getByRole("link", {name:"View posting"})).toHaveAttribute("href","https://in.jooble.org/jdp/-123");
    await expect(region.getByText("1 unread", {exact:true})).toBeVisible();
    await region.getByRole("button", {name:"Review (1)",exact:true}).click();
    await expect(region.getByRole("heading", {name:"Expired fixture"})).toBeVisible();
    await expect(region.getByRole("link", {name:"View posting"})).toHaveAttribute("href","https://himalayas.app/companies/fixture/jobs/expired");

    const other = await browser.newContext({ storageState: accounts[1].state });
    try {
      const second = await other.newPage();
      await second.goto("/dashboard/discover#job-alerts");
      await second.evaluate(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), { key, state });
      await second.reload();
      const inbox = second.getByRole("region", { name: "Personalized job alerts" });
      await expect(inbox.getByRole("checkbox", { name: "Enable personalized job alerts" })).not.toBeChecked();
      await expect(inbox.getByRole("heading", { name: fixture.name })).toHaveCount(0);
    } finally { await other.close(); }
  });
});
