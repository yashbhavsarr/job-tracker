import { stageMetrics } from "../analytics/metrics";
import type { Status } from "@/types/application";

type Link = { id: string; resumeId: string; role: string; company: string; status: Status; appliedOn: string | null };
type Event = { applicationId: string; status: Status };

function summarize(current: (Link & { history: Event[] })[], today: string) {
  const submitted = current.filter(app => app.appliedOn && app.appliedOn <= today);
  return {
    applications: current.map(({ id, role, company, status }) => ({ id, role, company, status })),
    metrics: { submitted: submitted.length, ...stageMetrics(submitted) },
  };
}

export type ResumeAnalytics = ReturnType<typeof summarize>;

export function byResume(links: Link[], events: Event[], today: string) {
  const apps = new Map(links.map(link => [link.id, { ...link, history: [] as Event[] }]));
  for (const event of events) apps.get(event.applicationId)?.history.push(event);
  const groups = new Map<string, (Link & { history: Event[] })[]>();
  for (const app of apps.values()) {
    const group = groups.get(app.resumeId) ?? [];
    group.push(app);
    groups.set(app.resumeId, group);
  }
  return (id: string) => summarize(groups.get(id) ?? [], today);
}
