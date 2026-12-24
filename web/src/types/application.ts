export const statuses = ["Saved", "Applied", "Screening", "Interview", "Offer", "Rejected", "Withdrawn"] as const;
export type Status = typeof statuses[number];
export const modes = ["Remote", "Hybrid", "On-site"] as const;

export type Company = { name: string; location: string };
export type Recruiter = { name: string; company: Company; email: string };
export type InterviewStage = { round: string; date: string };
export type StatusChange = { status: Status; date: string };

export type ApplicationFields = {
  company: string;
  role: string;
  location: string;
  mode: typeof modes[number];
  status: Status;
  date: string;
  description: string;
  url: string;
  salaryMin: string;
  salaryMax: string;
  notes: string;
  followUp: string;
  interviewDate: string;
};

export type Application = ApplicationFields & {
  id: string;
  history: StatusChange[];
  recruiter?: Recruiter;
  interviews?: InterviewStage[];
};
