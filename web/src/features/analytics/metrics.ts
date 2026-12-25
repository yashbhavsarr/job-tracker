import { statuses, type Status } from "@/types/application";
import { shift } from "../applications/fields";

export const ranges = ["7", "30", "90", "all"] as const;
export type Range = typeof ranges[number];

export function rangeStart(today: string, range: Range) {
  return range === "all" ? null : shift(today, 1 - Number(range));
}

export function weekStart(today: string) {
  return shift(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7));
}

type Submission = { id: string; date: string; status: Status };
type Event = { applicationId: string; status: Status };

export function stageMetrics(records: { history: { status: Status }[] }[]) {
  let interviewed = 0;
  let offers = 0;
  let rejected = 0;
  let responded = 0;
  let converted = 0;

  for (const { history } of records) {
    const stages = history.map(event => event.status);
    const interview = stages.indexOf("Interview");
    if (interview !== -1) {
      interviewed++;
      if (stages.indexOf("Offer", interview + 1) !== -1) converted++;
    }
    if (stages.includes("Offer")) offers++;
    if (stages.includes("Rejected")) rejected++;
    if (stages.some(stage => ["Screening", "Interview", "Offer", "Rejected"].includes(stage))) responded++;
  }

  return {
    interviewed, offers, rejected, responded, converted,
    responseRate: records.length ? Math.round(100 * responded / records.length) : null,
    conversionRate: interviewed ? Math.round(100 * converted / interviewed) : null,
  };
}

function activity(records: Submission[], today: string, start: string | null) {
  const buckets = new Map<string, number>();
  if (start) {
    const interval = shift(today, -6) === start ? 1 : 7;
    for (let date = start; date <= today; date = shift(date, interval)) buckets.set(date, 0);
    for (const { date } of records) {
      const days = (Date.parse(date) - Date.parse(start)) / 86400000;
      const key = shift(start, Math.floor(days / interval) * interval);
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
    return [...buckets].map(([date, count]) => ({ label: date.slice(5), count }));
  }

  if (records.length) {
    const earliest = records.reduce((first, item) => item.date < first ? item.date : first, today);
    const month = new Date(earliest.slice(0, 7) + "-01T00:00:00Z");
    while (month.toISOString().slice(0, 7) <= today.slice(0, 7)) {
      buckets.set(month.toISOString().slice(0, 7), 0);
      month.setUTCMonth(month.getUTCMonth() + 1);
    }
    for (const { date } of records) {
      const key = date.slice(0, 7);
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
  }
  return [...buckets].map(([label, count]) => ({ label, count }));
}

export function calculateAnalytics(submissions: Submission[], events: Event[], today: string, range: Range) {
  const start = rangeStart(today, range);
  const records = new Map<string, Submission & { history: Event[] }>();
  for (const item of submissions) {
    if (item.date <= today && (!start || item.date >= start)) records.set(item.id, { ...item, history: [] });
  }
  // Events arrive in event_no order within each application.
  for (const event of events) records.get(event.applicationId)?.history.push(event);
  const selected = [...records.values()];
  const monday = weekStart(today);
  return {
    ...stageMetrics(selected),
    total: selected.length,
    weekly: selected.filter(item => item.date >= monday).length,
    counts: statuses.map(status => ({ status, count: selected.filter(item => item.status === status).length })),
    activity: activity(selected, today, start),
  };
}
