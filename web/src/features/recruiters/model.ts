import type { Status } from "@/types/application";

export type Contact = {
  id: string;
  name: string;
  company: string;
  email: string;
};

export type Recruiter = Contact & {
  designation: string;
  phone: string;
  linkedin: string;
  createdAt: string;
  updatedAt: string;
  applications: { id: string; role: string; status: Status }[];
};

export function normalize(value: string) {
  return value.trim().toLowerCase();
}

export function directory(records: Recruiter[], query: string, company: string, recent: boolean, page: number) {
  const term = normalize(query);
  const matching = records.filter(item =>
    (!company || item.company === company) &&
    [item.name, item.company, item.email].some(value => normalize(value).includes(term))
  ).sort((a, b) => (recent ? b.createdAt.localeCompare(a.createdAt) : a.name.localeCompare(b.name))
    || a.id.localeCompare(b.id));
  const size = 8;
  const pages = Math.max(1, Math.ceil(matching.length / size));
  const current = Math.max(1, Math.min(page, pages));
  return { current, pages, count: matching.length, items: matching.slice((current - 1) * size, current * size) };
}

export function duplicateEmail(records: Contact[], email: string, exclude?: string) {
  const value = normalize(email);
  return !!value && records.some(item => item.id !== exclude && normalize(item.email) === value);
}

export function eligibleContacts(records: Contact[], company: string) {
  return records.filter(item => normalize(item.company) === normalize(company));
}
