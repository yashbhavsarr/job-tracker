import type { ApplicationFields } from "@/types/application";

export function dateKey(day: Date) {
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join("-");
}

export function shift(day: string, days: number) {
  const date = new Date(day + "T12:00:00");
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

export function blankApplication(today: string): ApplicationFields {
  return {
    company: "", role: "", location: "", mode: "Remote", status: "Applied", date: today,
    description: "", url: "", salaryMin: "", salaryMax: "", notes: "", followUp: "", interviewDate: "",
  };
}
