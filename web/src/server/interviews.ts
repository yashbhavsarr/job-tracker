import "server-only";

import { redirect } from "next/navigation";
import { monthBounds, shiftDay, validMonth } from "@/features/interviews/calendar-dates";
import { outcomes, type Interview, type Position } from "@/features/interviews/model";
import type { SessionClient } from "@/lib/supabase/session";
import type { Database } from "@/types/database";
import { requireAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { readPages } from "./read-pages";

type Row = Database["public"]["Tables"]["interviews"]["Row"];
const columns = "id, application_id, round_name, scheduled_on, scheduled_at, outcome, location, meeting_url, updated_at";

function summary(row: Omit<Row, "created_at" | "user_id" | "notes" | "completed_at" | "reminder_revision">): Interview {
  const outcome = outcomes.find(value => value === row.outcome);
  if (!outcome) throw new Error("Unknown interview outcome");
  return {
    id: row.id, applicationId: row.application_id, round: row.round_name,
    date: row.scheduled_on, at: row.scheduled_at, outcome,
    location: row.location ?? "", url: row.meeting_url ?? "", updatedAt: row.updated_at,
  };
}

export async function readInterviews(client: SessionClient, userId: string, applicationId?: string, month?: string) {
  const query = client.from("interviews").select(columns, { count: "exact" }).eq("user_id", userId).order("id");
  if (applicationId) query.eq("application_id", applicationId);
  if (month) {
    const { start, end, from, until } = monthBounds(month);
    query.or(`and(scheduled_on.gte.${start},scheduled_on.lt.${end}),and(scheduled_at.gte.${from},scheduled_at.lt.${until})`);
  }
  const rows = await readPages(query);
  return rows?.map(summary) ?? null;
}

async function interviewContext() {
  const context = await requireAccountContext();
  if (await hasRecovery(context.user)) redirect("/reset-password");
  return context;
}

export async function readInterviewWorkspace(calendar?: { month?: string }) {
  const { user, client } = await interviewContext();
  const month = calendar ? validMonth(calendar.month) ?? new Date().toISOString().slice(0, 7) : undefined;
  const [rows, interviews] = await Promise.all([
    readPages(client.from("applications").select("id, role, companies(name)", { count: "exact" })
      .eq("user_id", user.id).order("id")),
    readInterviews(client, user.id, undefined, month),
  ]);
  if (!rows || !interviews) return null;
  const positions: Position[] = [];
  for (const row of rows) {
    if (!row.companies) return null;
    positions.push({ id: row.id, role: row.role, company: row.companies.name });
  }
  return { interviews, positions, month };
}

export async function readInterview(id: string) {
  const { user, client } = await interviewContext();
  const { data, error } = await client.from("interviews").select(`${columns}, notes`)
    .match({ id, user_id: user.id }).maybeSingle();
  return error || !data ? null : { ...summary(data), notes: data.notes ?? "" };
}

export async function readUpcomingInterviews() {
  const { user, client } = await interviewContext();
  const now = new Date().toISOString();
  const earliestDay = shiftDay(now.slice(0, 10), -1);
  const query = client.from("interviews").select(columns, { count: "exact" })
    .eq("user_id", user.id).eq("outcome", "scheduled")
    .or(`scheduled_on.gte.${earliestDay},scheduled_at.gte.${earliestDay}`).order("id");
  const rows = await readPages(query);
  return rows?.map(summary) ?? null;
}
