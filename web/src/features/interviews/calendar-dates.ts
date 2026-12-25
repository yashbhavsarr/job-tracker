import { localSchedule, compareSchedule, period, type Interview } from "./model";

export function validMonth(value?: string) {
  return value && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null;
}

export function shiftMonth(month: string, delta: number) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}

export function lastDay(month: string) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return date.getUTCDate();
}

export function dateInMonth(day: string, month: string) {
  const number = Math.min(Number(day.slice(-2)), lastDay(month));
  return month + "-" + String(number).padStart(2, "0");
}

export function validDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const month = validMonth(value.slice(0, 7));
  return month && Number(value.slice(-2)) > 0 && dateInMonth(value, month) === value ? value : null;
}

export function shiftDay(day: string, delta: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function monthCells(month: string) {
  const first = month + "-01";
  const leading = (new Date(first + "T00:00:00Z").getUTCDay() + 6) % 7;
  const length = lastDay(month);
  const size = Math.ceil((leading + length) / 7) * 7;
  return Array.from({ length: size }, (_, index) =>
    index < leading || index >= leading + length ? null : shiftDay(first, index - leading)
  );
}

export function monthBounds(month: string) {
  const start = month + "-01";
  const end = month === "9999-12" ? "10000-01-01" : shiftMonth(month, 1) + "-01";
  // Include UTC instants that can fall inside this month in any local time zone.
  const from = month === "0001-01" ? start : shiftDay(start, -1);
  const until = month === "9999-12" ? "10000-01-02" : shiftDay(end, 1);
  return { start, end, from: from + "T00:00:00Z", until: until + "T00:00:00Z" };
}

export function groupByDay(interviews: Interview[], month: string) {
  const days = new Map<string, Interview[]>();
  for (const item of [...interviews].sort(compareSchedule)) {
    const { date } = localSchedule(item);
    if (!date.startsWith(month + "-")) continue;
    const group = days.get(date) ?? [];
    group.push(item);
    days.set(date, group);
  }
  return days;
}

export function upcomingInterviews(interviews: Interview[], now: number) {
  return interviews.filter(item => period(item, now) === "Upcoming").sort(compareSchedule);
}

export function relativeDay(day: string, today: string) {
  const days = (Date.parse(day) - Date.parse(today)) / 86400000;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return "In " + days + " days";
}
