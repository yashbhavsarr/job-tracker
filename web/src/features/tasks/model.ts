import { dateKey } from "../applications/fields";
import { localSchedule, toInstant } from "../interviews/model";
import { shiftDay } from "../interviews/calendar-dates";

export const managedTitle = "JobTrack · Application follow-up";
export const categories = ["follow-up", "interview preparation", "assessment", "networking", "general"] as const;
export const priorities = ["low", "medium", "high"] as const;
export const views = ["All", "Today", "Upcoming", "Overdue", "Completed"] as const;
export type Task = {
  id: string;
  title: string;
  category: typeof categories[number];
  priority: typeof priorities[number];
  applicationId: string | null;
  date: string;
  at: string | null;
  completedAt: string | null;
  updatedAt: string;
};
export type Position = { id: string; company: string; role: string };

export function taskView(task: Task, now: number) {
  if (task.completedAt) return "Completed";
  const today = dateKey(new Date(now));
  const { date } = localSchedule(task);
  if (date < today || (task.at && Date.parse(task.at) < now)) return "Overdue";
  return date === today ? "Today" : "Upcoming";
}

export function dueLabel(task: Task) {
  const { date, time } = localSchedule(task);
  return time ? date + " · " + time : date;
}

export function compareDue(a: Task, b: Task) {
  const first = localSchedule(a);
  const second = localSchedule(b);
  return first.date.localeCompare(second.date)
    || (a.at && b.at ? Date.parse(a.at) - Date.parse(b.at) : first.time.localeCompare(second.time))
    || a.id.localeCompare(b.id);
}

export function postpone(task: Task, today: string, days: number) {
  const date = shiftDay(today, days);
  const { time } = localSchedule(task);
  const at = time ? toInstant(date, time) : null;
  return time && !at ? null : { date, at };
}

export function taskSummary(tasks: Task[], now: number) {
  const counts = { Today: 0, Upcoming: 0, Overdue: 0, Completed: 0 };
  for (const task of tasks) counts[taskView(task, now)]++;
  const actionable = tasks.filter(task => !task.completedAt).sort(compareDue).slice(0, 5);
  return { counts, actionable };
}
