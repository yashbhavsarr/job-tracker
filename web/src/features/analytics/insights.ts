import { statuses, type Status } from "@/types/application";
import { shift } from "../applications/fields";
import { stageMetrics, weekStart } from "./metrics";

export type Submission = {
  id: string; date: string; status: Status; company: string; mode: string;
  source: string | null; resume: string | null;
};
export type Event = { eventNo: number; applicationId: string; status: Status; at: string; previous: Status | null; day: string };
type RecordWithHistory = Submission & { history: Event[] };
const minimum = 5;
const dayMs = 86400000;

export function distribution(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b);
  const count = ordered.length;
  const middle = Math.floor(count / 2);
  return {
    count,
    average: count ? ordered.reduce((sum, value) => sum + value, 0) / count : null,
    median: count ? (ordered[middle] + ordered[Math.floor((count - 1) / 2)]) / 2 : null,
  };
}

function breakdown(records: RecordWithHistory[], dimension: "company" | "mode" | "source" | "resume") {
  const groups = new Map<string, RecordWithHistory[]>();
  for (const record of records) {
    const name = record[dimension] ?? (dimension === "resume" ? "Unlinked" : "Unknown");
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(record);
  }
  return [...groups].map(([name, rows]) => ({ name, total: rows.length, ...stageMetrics(rows) }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

function strongest(rows: ReturnType<typeof breakdown>, missing: string) {
  const eligible = rows.filter(row => row.name !== missing && row.total >= minimum)
    .sort((a, b) => b.responded / b.total - a.responded / a.total);
  const [first, second] = eligible;
  return first && second && first.responded / first.total > second.responded / second.total ? first : null;
}

export function advanced(submissions: Submission[], events: Event[], start: string | null, today: string, overdue: number) {
  const records = new Map(submissions.map(row => [row.id, { ...row, history: [] as Event[] }]));
  for (const event of events) records.get(event.applicationId)?.history.push(event);
  const previousStart = start && shift(start, -(1 + (Date.parse(today) - Date.parse(start)) / dayMs));
  const selected = [...records.values()].filter(row => row.date <= today && (!start || row.date >= start));
  const previous = start && previousStart ? [...records.values()].filter(row => row.date >= previousStart && row.date < start) : [];
  const times = new Map<Status, number[]>(statuses.map(status => [status, []]));
  const response: number[] = [];
  const weeks = new Map<string, number>(), months = new Map<string, number>();
  const earliest = start ?? selected.reduce((first, row) => row.date < first ? row.date : first, today);
  for (let date = weekStart(earliest); date <= today; date = shift(date, 7)) weeks.set(date, 0);
  for (const row of selected) {
    const week = weekStart(row.date);
    weeks.set(week, (weeks.get(week) ?? 0) + 1);
    const history = row.history;
    const first = history.find(event => ["Screening", "Interview", "Offer", "Rejected"].includes(event.status));
    if (first && first.day >= row.date) response.push((Date.parse(first.day) - Date.parse(row.date)) / dayMs);
    for (let index = 1; index < history.length; index++) {
      const before = history[index - 1], after = history[index];
      const elapsed = Date.parse(after.at) - Date.parse(before.at);
      if (after.eventNo === before.eventNo + 1 && after.previous === before.status && elapsed >= 0) times.get(before.status)!.push(elapsed / dayMs);
    }
  }
  const monthStart = new Date(earliest.slice(0, 7) + "-01T00:00:00Z");
  while (monthStart.toISOString().slice(0, 7) <= today.slice(0, 7)) {
    months.set(monthStart.toISOString().slice(0, 7), 0);
    monthStart.setUTCMonth(monthStart.getUTCMonth() + 1);
  }
  for (const row of selected) {
    const month = row.date.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  const trend = (values: Map<string, number>) => [...values].map(([label, count]) => ({ label, count }));
  const company = breakdown(selected, "company"), source = breakdown(selected, "source");
  const mode = breakdown(selected, "mode"), resume = breakdown(selected, "resume");
  const current = stageMetrics(selected);
  const firstResponse = distribution(response);
  const prior = start && previous.length >= minimum && selected.length >= minimum
    ? { ...stageMetrics(previous), total: previous.length, start: previousStart, end: shift(start, -1) } : null;
  const insights: { text: string; href: string }[] = [];
  const best = strongest(source, "Unknown"), version = strongest(resume, "Unlinked");
  if (best) insights.push({ text: best.name + " had the highest observed response rate (" + best.responded + "/" + best.total + "). Review those roles before choosing where to apply.", href: "/dashboard/applications" });
  if (version) insights.push({ text: version.name + " led on responses (" + version.responded + "/" + version.total + "). Compare the roles linked to each version.", href: "/dashboard/resumes" });
  if (selected.length >= minimum && current.interviewed / selected.length < 0.2) {
    insights.push({ text: current.interviewed + " of " + selected.length + " submissions reached interview. Review role fit and tailor your résumé to the next posting.", href: "/dashboard/resumes" });
  }
  if (current.interviewed >= minimum && current.converted / current.interviewed < 0.2) {
    insights.push({ text: current.converted + " of " + current.interviewed + " interviewed applications reached an offer afterward. Review interview notes and practise the next round.", href: "/dashboard/interviews" });
  }
  if (prior && selected.length <= prior.total * 0.8) insights.push({ text: "Submissions fell from " + prior.total + " to " + selected.length + ". Set aside time for your weekly goal.", href: "/dashboard/settings" });
  if (firstResponse.count >= minimum && firstResponse.median! > 7) insights.push({ text: "Median first response took " + firstResponse.median + " days across " + firstResponse.count + " responses. Review your follow-up schedule.", href: "/dashboard/tasks" });
  if (overdue) insights.push({ text: overdue + " overdue follow-ups across your workspace. Review deadlines and reschedule where needed.", href: "/dashboard/tasks" });
  return {
    company, source, mode, resume, prior, insights, firstResponse,
    stages: [...times].map(([status, values]) => ({ status, ...distribution(values) })),
    weeks: trend(weeks), months: trend(months),
    interviewRate: selected.length ? Math.round(100 * current.interviewed / selected.length) : null,
    rejectionRate: selected.length ? Math.round(100 * current.rejected / selected.length) : null,
  };
}

export function productivity(dates: string[], completed: string[], today: string, goal: number | null) {
  const monday = weekStart(today);
  const weeks = Array.from({ length: 8 }, (_, index) => {
    const start = shift(monday, (index - 7) * 7);
    const end = shift(start, 7);
    const within = (date: string) => date >= start && date < end && date <= today;
    const submitted = dates.filter(within);
    return { start, applications: submitted.length, days: new Set(submitted).size, tasks: completed.filter(within).length };
  });
  const current = weeks[7];
  const goalPoints = goal ? 60 * Math.min(1, current.applications / goal) : 0;
  const days = Math.min(5, current.days) * 4, tasks = Math.min(5, current.tasks) * 4;
  const score = Math.round((goalPoints + days + tasks) * (goal ? 1 : 2.5));
  return { current, weeks, score, goal, goalPoints, days, tasks };
}
