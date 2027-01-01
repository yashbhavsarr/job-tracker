import type { Task } from "@/features/tasks/model";
import type { Interview } from "@/features/interviews/model";

﻿export const statuses = ["Saved", "Applied", "Screening", "Interview", "Offer", "Rejected", "Withdrawn"] as const;
export type Status = typeof statuses[number];
export const modes = ["Remote", "Hybrid", "On-site"] as const;

export type Company = { name: string; location: string };
export type Recruiter = { name: string; company: Company; email: string };
export type InterviewStage = { round: string; date: string };
export type StatusChange = { status: Status; date: string; previous?: Status | null };

export const sources = ["LinkedIn", "Indeed", "Naukri", "Company website", "Referral", "Recruiter", "Other"] as const;
export type ApplicationFields = {
  source?: typeof sources[number] | "";
  company: string;
  role: string;
  location: string;
  mode: typeof modes[number];
  status: Status;
  date: string;
  description: string;
  url: string;
  currency?: "INR" | "USD";
  salaryMin: string;
  salaryMax: string;
  notes: string;
  followUp: string;
  interviewDate: string;
};

export type ApplicationSummary = Pick<ApplicationFields, "company" | "role" | "currency" | "source" | "location" | "mode" | "status" | "date"> & {
  id: string;
  url?: string;
  postingIdentity?: string | null;
  submittedOn?: string | null;
  updatedAt?: string;
};

export type Application = ApplicationFields & ApplicationSummary & {
  history: StatusChange[];
  recruiter?: Recruiter;
  linkedResume?: { id: string; name: string; version: number };
  contact?: { id: string; name: string; email: string };
  interviews?: InterviewStage[];
  rounds?: Interview[];
  tasks?: Task[];
};
