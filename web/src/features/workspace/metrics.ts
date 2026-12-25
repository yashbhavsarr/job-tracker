import { statuses, type Application } from "@/types/application";
import { shift } from "./demo-data";
import { stageMetrics, weekStart } from "../analytics/metrics";

export function summarize(records: Application[], today: string) {
  const submitted = records.filter(item => item.history.some(event => event.status !== "Saved"));
  const start = weekStart(today);
  const counts = statuses.map(status => ({ status, count: records.filter(item => item.status === status).length }));
  const companies = new Map<string, number>();
  for (const item of submitted) {
    companies.set(item.company, (companies.get(item.company) ?? 0) + 1);
  }
  return {
    total: submitted.length, counts,
    active: records.filter(item => ["Applied", "Screening", "Interview"].includes(item.status)).length,
    upcoming: records.filter(item => item.status === "Interview" && item.interviewDate >= today).length,
    ...stageMetrics(submitted),
    weekly: submitted.filter(item => item.date >= start && item.date <= today).length,
    companies: [...companies].sort((a, b) => b[1] - a[1]),
    recent: [...submitted].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4),
    activity: Array.from({ length: 7 }, (_, i) => ({
      label: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i],
      count: submitted.filter(item => item.date === shift(start, i)).length,
    })),
    weeks: Array.from({ length: 6 }, (_, i) => {
      const from = shift(start, (i - 5) * 7);
      return { label: from.slice(5), count: submitted.filter(item => item.date >= from && item.date < shift(from, 7)).length };
    }),
    months: Array.from({ length: 6 }, (_, i) => {
      const month = new Date(today.slice(0, 7) + "-01T12:00:00");
      month.setMonth(month.getMonth() + i - 5);
      const key = month.getFullYear() + "-" + String(month.getMonth() + 1).padStart(2, "0");
      return { label: month.toLocaleString("en", { month: "short" }), count: submitted.filter(item => item.date.startsWith(key)).length };
    }),
  };
}
