import "server-only";

import { redirect } from "next/navigation";
import { requireAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { dateKey } from "@/features/applications/fields";
import type { Application, ApplicationFields, ApplicationSummary, Status } from "@/types/application";
import type { Database } from "@/types/database";

type DbStatus = Database["public"]["Enums"]["application_status"];
export const dbStatus = {
  Saved: "saved", Applied: "applied", Screening: "screening", Interview: "interview",
  Offer: "offer", Rejected: "rejected", Withdrawn: "withdrawn",
} satisfies Record<Status, DbStatus>;

export const dbMode = {
  Remote: "remote", Hybrid: "hybrid", "On-site": "on_site",
} satisfies Record<ApplicationFields["mode"], string>;

export const followUpTitle = "JobTrack · Application follow-up";
export const interviewRound = "JobTrack · Application interview";

function label<T extends string>(values: Record<T, string>, value: string): T {
  const match = (Object.keys(values) as T[]).find(key => values[key] === value);
  if (!match) throw new Error("Unknown application value");
  return match;
}

export function statusLabel(status: DbStatus) {
  return label(dbStatus, status);
}

export async function readPages<T>(query: {
  range: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>;
}) {
  const rows: T[] = [];
  const size = 500;
  // The API can cap a page below the requested size. Use the exact count when available.
  for (;;) {
    const { data, error, count } = await query.range(rows.length, rows.length + size - 1);
    if (error || !data) return null;
    if (data.length === 0) return count !== null && rows.length < count ? null : rows;
    rows.push(...data);
    if (rows.length === count) return rows;
  }
}

const summaryColumns = "id, role, location, work_mode, status, saved_on, applied_on, updated_at, companies(name)";
const overviewColumns = `${summaryColumns}, interviews(round_name, scheduled_on, outcome, scheduled_at), application_status_history(new_status)`;
type SummaryRow = Pick<Database["public"]["Tables"]["applications"]["Row"],
  "id" | "role" | "location" | "work_mode" | "status" | "saved_on" | "applied_on" | "updated_at"
> & {
  companies: { name: string };
  interviews?: Pick<Database["public"]["Tables"]["interviews"]["Row"],
    "round_name" | "scheduled_on" | "outcome" | "scheduled_at"
  >[];
  application_status_history?: { new_status: DbStatus }[];
};

function summary(row: SummaryRow) {
  return {
    id: row.id, company: row.companies.name, role: row.role, location: row.location ?? "",
    status: statusLabel(row.status), mode: label(dbMode, row.work_mode),
    date: (row.status === "saved" ? row.saved_on : row.applied_on) ?? row.applied_on ?? "",
    submittedOn: row.applied_on, updatedAt: row.updated_at,
  };
}

export async function readApplications(overview = false) {
  const { client, user } = await requireAccountContext();
  if (await hasRecovery(user)) redirect("/reset-password");
  const today = dateKey(new Date());
  const records: (ApplicationSummary & { receivedOffer: boolean; interviewDate: string })[] = [];
  const table = client.from("applications");
  const data: SummaryRow[] | null = overview
    ? await readPages(table.select(overviewColumns, { count: "exact" }).eq("user_id", user.id)
      .eq("application_status_history.new_status", "offer").order("id"))
    : await readPages(table.select(summaryColumns, { count: "exact" }).eq("user_id", user.id).order("id"));
  if (!data) return null;
  for (const row of data) {
    if (!row.companies) return null;
    const interview = row.interviews?.find(item =>
      item.round_name === interviewRound && item.outcome === "scheduled" && !item.scheduled_at
    );
    records.push({
      ...summary(row), interviewDate: interview?.scheduled_on ?? "",
      receivedOffer: !!row.application_status_history?.length,
    });
  }
  return { today, records };
}

export async function readApplication(id: string, includeHistory: boolean): Promise<Application | null> {
  const { client, user } = await requireAccountContext();
  if (await hasRecovery(user)) redirect("/reset-password");
  const { data, error } = await client.from("applications")
    .select(`${summaryColumns}, description, notes, salary_min_usd, salary_max_usd, posting_url,
      tasks(title, due_on, completed_at), interviews(round_name, scheduled_on, outcome, scheduled_at)`)
    .match({ user_id: user.id, id }).single();
  if (error || !data.companies) return null;
  const events = includeHistory
    ? await readPages(client.from("application_status_history")
      .select("previous_status, new_status, changed_at", { count: "exact" })
      .match({ user_id: user.id, application_id: id }).order("event_no"))
    : [];
  if (!events) return null;
  const followUp = data.tasks.find(task => task.title === followUpTitle && !task.completed_at);
  const interview = data.interviews.find(item =>
    item.round_name === interviewRound && item.outcome === "scheduled" && !item.scheduled_at
  );
  return {
    ...summary(data), description: data.description ?? "", notes: data.notes ?? "",
    url: data.posting_url ?? "", salaryMin: String(data.salary_min_usd ?? ""),
    salaryMax: String(data.salary_max_usd ?? ""), followUp: followUp?.due_on ?? "",
    interviewDate: interview?.scheduled_on ?? "",
    history: events.map(event => ({
      previous: event.previous_status === null ? null : statusLabel(event.previous_status),
      status: statusLabel(event.new_status),
      date: event.changed_at,
    })),
  };
}
