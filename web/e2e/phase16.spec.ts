import { expect, test } from "./fixtures";
import { target } from "./target";

test.describe("Phase 16 apply and track", () => {
  test.skip(!target, "Requires dedicated local Supabase accounts. See e2e/README.md.");

  test("a Saved posting stays saved until explicit confirmation; date, history and metadata are preserved", async ({ page, fixture, accounts }) => {
    const { name, account: { db, owner } } = fixture;
    const url = "https://job-boards.greenhouse.io/jobtrack-fixture/jobs/" + String(BigInt("0x" + crypto.randomUUID().replaceAll("-", "").slice(0, 16)));
    const created = await db.rpc("save_application_with_source", {
      p_company: name, p_role: name, p_status: "saved", p_date: "2025-01-01", p_work_mode: "remote",
      p_url: url, p_description: "Synthetic job description", p_notes: "Keep these notes",
      p_request_id: crypto.randomUUID(), p_source: "Company website",
    });
    expect(created.error).toBeNull();
    const id = created.data!;
    const getRow = () => db.from("applications").select("status, applied_on, saved_on, notes, description, posting_url")
      .match({ id, user_id: owner }).single();
    await page.goto("/dashboard/applications?application=" + id);
    const panel = page.getByRole("region", { name: "Track application submission" });
    const confirm = panel.getByRole("button", { name: "Confirm submission" });
    await expect(panel.getByText("Tracked · Saved")).toBeVisible();
    await expect(panel.getByRole("link", { name: "Open employer application" })).toHaveAttribute("href", url);
    await expect(confirm).toBeDisabled();
    expect((await getRow()).data).toMatchObject({ status: "saved", applied_on: null });
    await page.reload();
    await panel.getByLabel("Submission date").fill("2025-01-03");
    await panel.getByRole("checkbox").check();
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(page.getByRole("dialog", { name })).toContainText("Saved → Applied");
    const result = await getRow();
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ status: "applied", applied_on: "2025-01-03", saved_on: "2025-01-01",
      notes: "Keep these notes", description: "Synthetic job description", posting_url: url });
    const history = await db.from("application_status_history").select("previous_status,new_status")
      .match({ application_id: id, user_id: owner }).order("event_no");
    expect(history.error).toBeNull();
    expect(history.data).toEqual([{ previous_status: null, new_status: "saved" }, { previous_status: "saved", new_status: "applied" }]);
    const other = await accounts[1].db.from("applications").select("id").eq("id", id);
    expect(other.error).toBeNull(); expect(other.data).toEqual([]);
  });
});
