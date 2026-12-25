import "server-only";

import { redirect } from "next/navigation";
import type { Contact, Recruiter } from "@/features/recruiters/model";
import { requireAccountContext } from "./auth";
import { hasRecovery } from "./recovery";
import { readPages } from "./read-pages";
import { statusLabel } from "./applications";

async function recruiterContext() {
  const context = await requireAccountContext();
  if (await hasRecovery(context.user)) redirect("/reset-password");
  return context;
}

export async function readDirectory() {
  const { client, user } = await recruiterContext();
  const [contacts, companies, links] = await Promise.all([
    readPages(client.from("recruiters")
      .select("id, company_id, name, designation, email, phone, linkedin_url, created_at, updated_at", { count: "exact" })
      .eq("user_id", user.id).order("id")),
    readPages(client.from("companies").select("id, name", { count: "exact" }).eq("user_id", user.id).order("id")),
    readPages(client.from("applications").select("id, recruiter_id, role, status", { count: "exact" })
      .eq("user_id", user.id).not("recruiter_id", "is", null).order("id")),
  ]);
  if (!contacts || !companies || !links) return null;
  const names = new Map(companies.map(row => [row.id, row.name]));
  const records = new Map<string, Recruiter>();
  for (const row of contacts) {
    const company = names.get(row.company_id);
    if (!company) return null;
    records.set(row.id, {
      id: row.id, name: row.name, company, designation: row.designation ?? "", email: row.email ?? "",
      phone: row.phone ?? "", linkedin: row.linkedin_url ?? "", createdAt: row.created_at,
      updatedAt: row.updated_at, applications: [],
    });
  }
  for (const link of links) {
    if (link.recruiter_id) records.get(link.recruiter_id)?.applications.push({
      id: link.id, role: link.role, status: statusLabel(link.status),
    });
  }
  return { records: [...records.values()], companies: companies.map(row => row.name).sort() };
}

export async function readRecruiterChoices(): Promise<Contact[] | null> {
  const { client, user } = await recruiterContext();
  const rows = await readPages(client.from("recruiters").select("id, name, email, companies(name)", { count: "exact" })
    .eq("user_id", user.id).order("id"));
  if (!rows || rows.some(row => !row.companies)) return null;
  return rows.map(row => ({ id: row.id, name: row.name, email: row.email ?? "", company: row.companies.name }));
}

export async function readRecruiterNotes(id: string, version: string) {
  const { client, user } = await recruiterContext();
  const { data, error } = await client.from("recruiters").select("notes")
    .match({ user_id: user.id, id, updated_at: version }).maybeSingle();
  return error || !data ? null : data.notes ?? "";
}
