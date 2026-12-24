import type { Application, ApplicationFields, Status } from "@/types/application";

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

const examples: [string, string, Status, number][] = [
  ["Linear", "Product Designer", "Interview", 0],
  ["Notion", "Frontend Engineer", "Applied", 1],
  ["Figma", "UX Designer", "Offer", 2],
  ["Vercel", "Software Engineer", "Screening", 3],
  ["Stripe", "Platform Engineer", "Saved", 4],
  ["Canva", "Design Engineer", "Applied", 6],
  ["GitLab", "Backend Engineer", "Interview", 8],
  ["Airtable", "Product Manager", "Rejected", 12],
  ["Slack", "UI Engineer", "Withdrawn", 16],
  ["Duolingo", "Mobile Engineer", "Applied", 20],
  ["Notion", "Product Analyst", "Screening", 24],
  ["Dropbox", "Systems Engineer", "Offer", 32],
  ["Linear", "UX Researcher", "Rejected", 45],
  ["Asana", "Data Analyst", "Applied", 65],
  ["Figma", "Design Intern", "Withdrawn", 91],
  ["Canva", "Product Designer", "Interview", 122],
];

export function sampleApplications(today: string): Application[] {
  return examples.map(([company, role, status, age], index) => {
    const date = shift(today, -age);
    const location = ["San Francisco", "New York", "Austin"][index % 3];
    const interviewDate = status === "Interview" ? shift(today, index + 2) : "";
    const path: Status[] = status === "Offer" ? ["Applied", "Screening", "Interview", "Offer"]
      : status === "Saved" || status === "Applied" ? [status] : ["Applied", status];
    return {
      ...blankApplication(date),
      id: "sample-" + index, company, role, status, location, interviewDate,
      mode: (["Remote", "Hybrid", "On-site"] as const)[index % 3],
      description: "Work with the product team on the " + company + " workspace. Improve accessibility and simplify common workflows.",
      notes: "Review the product and prepare a short case study.",
      url: "https://example.com/jobs/" + index,
      salaryMin: String(85000 + index * 1000), salaryMax: String(125000 + index * 1000),
      followUp: status === "Applied" ? shift(today, 3) : "",
      recruiter: { name: "Alex Morgan", company: { name: company, location }, email: "alex@example.com" },
      interviews: interviewDate ? [{ round: "Team interview", date: interviewDate }] : [],
      history: path.map((step, i) => ({ status: step, date: shift(date, Math.min(i, age)) })),
    };
  });
}

export function updateApplication(previous: Application | undefined, fields: ApplicationFields, today: string): Application {
  const history = previous?.history ?? [];
  const changed = previous?.status !== fields.status;
  return {
    ...previous, ...fields,
    date: previous?.status === "Saved" && fields.status !== "Saved" && !history.some(event => event.status !== "Saved") ? today : fields.date,
    id: previous?.id ?? crypto.randomUUID(),
    history: changed ? [...history, { status: fields.status, date: previous ? today : fields.date }] : history,
    interviews: fields.interviewDate ? [{ round: "Team interview", date: fields.interviewDate }] : [],
    recruiter: previous?.company === fields.company ? previous.recruiter : undefined,
  };
}
