"use server";

import { getAccountContext } from "./auth";
import { hasRecovery } from "./recovery";

export async function searchWorkspace(term: string) {
  if (typeof term !== "string" || term.trim().length < 2 || term.length > 80) return [];
  const context = await getAccountContext();
  if (!context || await hasRecovery(context.user)) return null;
  const { client, user } = context;
  const pattern = "%" + term.trim().replace(/[\\%_*]/g, "\\$&") + "%";
  const [apps, companies, recruiters, interviews, resumes, tasks] = await Promise.all([
    client.from("applications").select("id, role, companies(name)").eq("user_id", user.id)
      .ilike("role", pattern).order("id").limit(5),
    client.from("companies").select("id, name").eq("user_id", user.id).ilike("name", pattern).order("id").limit(5),
    client.from("recruiters").select("id, name, email").eq("user_id", user.id).ilike("name", pattern).order("id").limit(5),
    client.from("interviews").select("id, round_name, applications(role, companies(name))")
      .eq("user_id", user.id).ilike("round_name", pattern).order("id").limit(5),
    client.from("resumes").select("id, name, version").eq("user_id", user.id).ilike("name", pattern).order("id").limit(5),
    client.from("tasks").select("id, title").eq("user_id", user.id).ilike("title", pattern).order("id").limit(5),
  ]);
  if (!apps.data || !companies.data || !recruiters.data || !interviews.data || !resumes.data || !tasks.data) return null;
  return [
    ...apps.data.map(row => ({ group: "Applications", label: row.role + " · " + row.companies.name, href: "/dashboard/applications?application=" + row.id })),
    ...companies.data.map(row => ({ group: "Companies", label: row.name, href: "/dashboard/applications?company=" + encodeURIComponent(row.name) })),
    ...recruiters.data.map(row => ({ group: "Recruiters", label: row.name + (row.email ? " · " + row.email : ""), href: "/dashboard/recruiters?recruiter=" + row.id })),
    ...interviews.data.map(row => ({ group: "Interviews", label: row.round_name + " · " + row.applications.companies.name + " · " + row.applications.role, href: "/dashboard/interviews?interview=" + row.id })),
    ...resumes.data.map(row => ({ group: "Résumés", label: row.name + " · v" + row.version, href: "/dashboard/resumes?resume=" + row.id })),
    ...tasks.data.map(row => ({ group: "Tasks", label: row.title, href: "/dashboard/tasks?task=" + row.id })),
  ];
}
