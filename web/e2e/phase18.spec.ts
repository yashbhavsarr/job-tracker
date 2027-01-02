import { expect, test } from "./fixtures";
import { target } from "./target";

test.describe("Phase 18 Discover release regression", () => {
  test.skip(!target, "Requires isolated local accounts.");

  test("board management, profile preferences and responsive section navigation are account scoped", async ({ page, accounts, browser, fixture }) => {
    await page.goto("/dashboard/discover#employer-boards");
    const boards = page.getByRole("region", { name: "Employer boards" });
    const profile = page.getByRole("region", { name: "Recommendation profile" });
    const add = boards.getByRole("button", { name: "Add board" });
    const name = boards.getByRole("textbox", { name: "Employer name" });
    const url = boards.getByRole("textbox", { name: "Public board URL" });
    await expect(add).toBeVisible();
    await name.fill(fixture.name);
    await url.fill("https://example.com/jobs");
    await add.click();
    await expect(page.getByRole("alert").filter({ hasText: "public Greenhouse or Lever board URL" })).toBeVisible();
    await url.fill("https://job-boards.greenhouse.io/jobtrack-fixture");
    await add.click();
    await expect(boards.getByText("1/8 connected")).toBeVisible();
    await name.fill("Ashby fixture");
    await url.fill("https://jobs.ashbyhq.com/fixture-company");
    await add.click();
    await expect(boards.getByText("Link only · open and capture a posting", { exact: false })).toBeVisible();
    await expect(boards.getByRole("link", { name: "Open board" })).toHaveAttribute("href", "https://jobs.ashbyhq.com/fixture-company");
    await boards.getByRole("button", { name: "Remove board Ashby fixture" }).click();
    await name.fill("Remote fixture");
    await url.fill("https://himalayas.app/companies/fixture-company/jobs");
    await add.click();
    await expect(boards.getByRole("link", { name: "Open board" })).toHaveAttribute("href", "https://himalayas.app/companies/fixture-company/jobs");
    await boards.getByRole("button", { name: "Remove board Remote fixture" }).click();
    await expect(boards.getByText("1/8 connected")).toBeVisible();

    await name.fill("Duplicate");
    await url.fill("https://job-boards.greenhouse.io/jobtrack-fixture");
    await add.click();
    await expect(page.getByRole("alert").filter({ hasText: "already added" })).toBeVisible();

    await page.getByRole("navigation", { name: "Discover sections" }).getByRole("link", { name: "Recommendation profile" }).click();
    await profile.getByRole("textbox", { name: "Confirmed skills (comma-separated)" }).fill("Apex, LWC");
    await profile.getByRole("textbox", { name: "Preferred role" }).fill("Salesforce Developer");
    await profile.getByRole("button", { name: "Save recommendation profile" }).click();
    await expect(page.getByText("Recommendation profile saved in this browser.")).toBeVisible();
    await page.reload();
    await expect(boards).toBeHidden();
    await expect(profile.getByRole("textbox", { name: "Preferred role" })).toHaveValue("Salesforce Developer");
    const navigation = page.getByRole("navigation", { name: "Discover sections" });
    for (const width of [360, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect(navigation.getByRole("link", { name: "Job results" })).toHaveAttribute("href", "#job-results");
    }
    await navigation.getByRole("link", { name: "Job results" }).click();
    await expect(page.getByRole("region", { name: "Search jobs" })).toBeVisible();
    await expect(profile).toBeHidden();
    await expect(navigation.getByRole("link", { name: "Job results" })).toHaveAttribute("aria-current", "location");
    await expect(page.getByRole("button", { name: "Recommended", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByText("More filters", { exact: true }).click();
    await expect(page.getByLabel("Experience level (title and explicit minimum)")).toBeVisible();
    await page.getByText("More filters", { exact: true }).click();
    for (const width of [360, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    const search = page.getByRole("region", { name: "Search jobs" });
    await expect(search.getByRole("button", { name: "Search jobs", exact: true })).toBeEnabled();
    await expect(search.getByRole("button", { name: "Find recommended jobs" })).toBeEnabled();
    await expect(page.getByRole("region", { name: "Search other job platforms" }).getByRole("button", { name: "LinkedIn", exact: true })).toBeDisabled();
    await search.getByRole("button", { name: "Use my preferences" }).click();
    await expect(search.getByRole("searchbox", { name: "Job keyword" })).toHaveValue("Salesforce Developer");
    const platforms = page.getByRole("region", { name: "Search other job platforms" });
    await search.getByRole("textbox", { name: "Location", exact: true }).fill("Ahmedabad, India");
    const expected = [
      ["LinkedIn", "www.linkedin.com"], ["Google Jobs", "www.google.com"],
      ["Indeed", "in.indeed.com"], ["Naukri", "www.naukri.com"],
    ];
    for (const [name, hostname] of expected) {
      const shortcut = platforms.getByRole("link", { name: "Search " + name + " (opens in a new tab)" });
      await expect(shortcut).toHaveAttribute("target", "_blank");
      await expect(shortcut).toHaveAttribute("rel", "noopener noreferrer");
      const href = new URL((await shortcut.getAttribute("href"))!);
      expect(href.hostname).toBe(hostname);
      expect(decodeURIComponent(href.href.replaceAll("+", " "))).toContain("Salesforce Developer");
    }
    await platforms.getByRole("button", { name: "Capture a posting" }).click();
    const capture = page.getByRole("dialog", { name: "Quick import" });
    const postingId = fixture.name.replace("JT-E2E-", "").replaceAll("-", "").slice(0, 16);
    const postingUrl = "https://in.indeed.com/viewjob?jk=" + postingId;
    await capture.getByRole("textbox", { name: "Job link (optional)" }).fill(postingUrl);
    await capture.getByRole("textbox", { name: "Job posting text" }).fill("Company: " + fixture.name + "\nJob title: " + fixture.name + "\nLocation: Ahmedabad\nWork mode: Hybrid");
    await capture.getByRole("button", { name: "Fill application details" }).click();
    await expect(capture.getByRole("textbox", { name: "Company *", exact: true })).toHaveValue(fixture.name);
    await expect(capture.getByRole("combobox", { name: "Source", exact: true })).toHaveValue("Indeed");
    await expect(capture.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("Saved");
    const before = await accounts[0].db.from("applications").select("id").eq("posting_url", postingUrl);
    expect(before.error).toBeNull();
    expect(before.data).toHaveLength(0);
    await capture.getByRole("button", { name: "Save application" }).click();
    await expect(capture).toBeHidden();
    await expect(page.getByText("Application saved. Find it in Applications.")).toBeVisible();
    const after = await accounts[0].db.from("applications").select("status,source,posting_identity").eq("posting_url", postingUrl).single();
    expect(after.error).toBeNull();
    expect(after.data).toEqual({status: "saved", source: "Indeed", posting_identity: "indeed:" + postingId});
    await expect(search.getByRole("searchbox", { name: "Job keyword" })).toHaveValue("Salesforce Developer");
    await page.goto("/dashboard/discover#india-search");
    await expect(page.getByRole("region", { name: "Discovered jobs" })).toBeVisible();
    await expect(navigation.getByRole("link", { name: "Job results" })).toHaveAttribute("aria-current", "location");
    await page.setViewportSize({ width: 360, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.setViewportSize({ width: 1440, height: 900 });
    const first = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.startsWith("jobtrack:discover:") || key.startsWith("jobtrack:recommendations:"))));
    const second = await browser.newContext({ storageState: accounts[1].state });
    try {
      const other = await second.newPage();
      await other.goto("/dashboard/discover#employer-boards");
      await other.evaluate(entries => Object.entries(entries).forEach(([key, value]) => localStorage.setItem(key, value)), first);
      await other.reload();
      await expect(other.getByRole("region", { name: "Employer boards" }).getByText("0/8 connected")).toBeVisible();
      await other.getByRole("navigation", { name: "Discover sections" }).getByRole("link", { name: "Recommendation profile" }).click();
      await expect(other.getByRole("textbox", { name: "Preferred role" })).toHaveValue("");
    } finally { await second.close(); }
    await navigation.getByRole("link", { name: "Employer boards" }).click();
    await expect(boards.getByText("1/8 connected")).toBeVisible();
    await boards.getByRole("button", { name: "Remove board " + fixture.name }).click();
    await expect(boards.getByText("0/8 connected")).toBeVisible();
    await navigation.getByRole("link", { name: "Recommendation profile" }).click();
    await profile.getByRole("button", { name: "Clear profile" }).click();
    await expect(profile.getByRole("textbox", { name: "Preferred role" })).toHaveValue("");
  });
});
