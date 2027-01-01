import "server-only";

import { redirect } from "next/navigation";
import { requireAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { readPages } from "./read-pages";
import { readTasks } from "./tasks";
import { readInterviews } from "./interviews";
import { applicationRound } from "@/features/interviews/model";
import { dateKey } from "@/features/applications/fields";
import { sources } from "@/types/application";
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

function label<T extends string>(values: Record<T, string>, value: string): T {
  const match = (Object.keys(values) as T[]).find(key => values[key] === value);
  if (!match) throw new Error("Unknown application value");
  return match;
}

export function statusLabel(status: DbStatus) {
  return label(dbStatus, status);
}

const summaryColumns = "id, salary_min_inr, salary_max_inr, salary_min_usd, salary_max_usd, source, role, location, work_mode, status, saved_on, applied_on, updated_at, posting_url, posting_identity, companies(name)";
const overviewColumns = `${summaryColumns}, application_status_history(new_status)`;
type SummaryRow = Pick<Database["public"]["Tables"]["applications"]["Row"],
  "id" | "salary_min_inr" | "salary_max_inr" | "salary_min_usd" | "salary_max_usd" | "role" | "source" | "location" | "work_mode" | "status" | "saved_on" | "applied_on" | "updated_at" | "posting_url" | "posting_identity"
> & {
  companies: { name: string };
  application_status_history?: { new_status: DbStatus }[];
};

function summary(row: SummaryRow): ApplicationSummary {
  return {
    currency: row.salary_min_usd !== null || row.salary_max_usd !== null ? "USD" :
      row.salary_min_inr !== null || row.salary_max_inr !== null ? "INR" : undefined,
    id: row.id, source: sources.find(value => value === row.source) ?? "", company: row.companies.name, role: row.role, location: row.location ?? "",
    status: statusLabel(row.status), mode: label(dbMode, row.work_mode),
    date: (row.status === "saved" ? row.saved_on : row.applied_on) ?? row.applied_on ?? "",
    submittedOn: row.applied_on, updatedAt: row.updated_at,
    url: row.posting_url ?? "", postingIdentity: row.posting_identity,
  };
}

export async function readApplications(overview = false) {
  const { client, user } = await requireAccountContext();
  if (await hasRecovery(user)) redirect("/reset-password");
  const today = dateKey(new Date());
  const records: (ApplicationSummary & { receivedOffer: boolean })[] = [];
  const table = client.from("applications");
  const data: SummaryRow[] | null = overview
    ? await readPages(table.select(overviewColumns, { count: "exact" }).eq("user_id", user.id)
      .eq("application_status_history.new_status", "offer").order("id"))
    : await readPages(table.select(summaryColumns, { count: "exact" }).eq("user_id", user.id).order("id"));
  if (!data) return null;
  for (const row of data) {
    if (!row.companies) return null;
    records.push({
      ...summary(row),
      receivedOffer: !!row.application_status_history?.length,
    });
  }
  return { today, records };
}

export async function readApplication(id: string, includeHistory: boolean): Promise<Application | null> {
  const { client, user } = await requireAccountContext();
  if (await hasRecovery(user)) redirect("/reset-password");
  const { data, error } = await client.from("applications")
    .select(`${summaryColumns}, recruiters(id, name, email), resumes(id, name, version), description, notes,
      tasks(title, due_on, completed_at), interviews(round_name, scheduled_on, outcome, scheduled_at)`)
    .eq("tasks.title", followUpTitle).is("tasks.completed_at", null)
    .eq("interviews.round_name", applicationRound).eq("interviews.outcome", "scheduled").is("interviews.scheduled_at", null)
    .match({ user_id: user.id, id }).single();
  if (error || !data.companies) return null;
  const [events, rounds, tasks] = includeHistory
    ? await Promise.all([readPages(client.from("application_status_history")
      .select("previous_status, new_status, changed_at", { count: "exact" })
      .match({ user_id: user.id, application_id: id }).order("event_no")),
      readInterviews(client, user.id, id), readTasks(client, user.id, { applicationId: id })])
    : [[], [], []];
  if (!events || !rounds || !tasks) return null;
  const followUp = data.tasks.find(task => task.title === followUpTitle && !task.completed_at);
  const interview = data.interviews[0];
  return {
    ...summary(data),
    linkedResume: data.resumes ?? undefined,
    contact: data.recruiters ? { id: data.recruiters.id, name: data.recruiters.name, email: data.recruiters.email ?? "" } : undefined,
    description: data.description ?? "", notes: data.notes ?? "",
    url: data.posting_url ?? "", salaryMin: String(data.salary_min_inr ?? data.salary_min_usd ?? ""),
    salaryMax: String(data.salary_max_inr ?? data.salary_max_usd ?? ""), followUp: followUp?.due_on ?? "",
    interviewDate: interview?.scheduled_on ?? "", rounds, tasks,
    history: events.map(event => ({
      previous: event.previous_status === null ? null : statusLabel(event.previous_status),
      status: statusLabel(event.new_status),
      date: event.changed_at,
    })),
  };
}
