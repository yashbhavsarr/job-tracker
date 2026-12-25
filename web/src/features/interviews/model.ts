import { dateKey } from "../applications/fields";

export const applicationRound = "JobTrack · Application interview";
export const outcomes = ["scheduled", "completed", "passed", "failed", "cancelled"] as const;
export type Outcome = typeof outcomes[number];
export type Interview = {
  id: string;
  applicationId: string;
  round: string;
  date: string | null;
  at: string | null;
  outcome: Outcome;
  location: string;
  url: string;
  updatedAt: string;
};
export type InterviewDetail = Interview & { notes: string };
export type Position = { id: string; company: string; role: string };

export function formatOf({ location, url }: Pick<Interview, "location" | "url">) {
  if (url && location) return "Online or in person";
  if (url) return "Online";
  return location ? "In person" : "Unspecified";
}

export function localSchedule(item: Pick<Interview, "date" | "at">) {
  if (!item.at) return { date: item.date ?? "", time: "" };
  const local = new Date(item.at);
  return { date: dateKey(local), time: local.toTimeString().slice(0, 5) };
}

export function toInstant(date: string, time: string) {
  const local = new Date(date + "T" + time);
  if (!Number.isFinite(local.getTime())) return null;
  const result = localSchedule({ date: null, at: local.toISOString() });
  // A daylight-saving gap can silently normalize an invalid local time.
  return result.date === date && result.time === time ? local.toISOString() : null;
}

export function scheduleLabel(item: Pick<Interview, "date" | "at">) {
  return item.at ? new Date(item.at).toLocaleString(undefined, {
    dateStyle: "medium", timeStyle: "short",
  }) : item.date + " · Date only";
}

export function period(item: Pick<Interview, "date" | "at" | "outcome">, now: number) {
  if (item.outcome === "cancelled") return "Cancelled";
  if (item.outcome !== "scheduled") return "Past";
  const upcoming = item.at ? Date.parse(item.at) >= now : (item.date ?? "") >= dateKey(new Date(now));
  return upcoming ? "Upcoming" : "Past";
}

export function compareSchedule(a: Interview, b: Interview) {
  const first = localSchedule(a);
  const second = localSchedule(b);
  // Compare instants on the same local day, including repeated clock times at DST fall-back.
  const order = a.at && b.at ? Date.parse(a.at) - Date.parse(b.at) : first.time.localeCompare(second.time);
  return first.date.localeCompare(second.date) || order || a.id.localeCompare(b.id);
}
