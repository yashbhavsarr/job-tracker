import type { ReactNode } from "react";
import { BriefcaseBusiness, CalendarDays, CircleCheck, Layers } from "lucide-react";
import { Panel } from "@/components/workspace";
import type { ApplicationSummary } from "@/types/application";
import { readableDay } from "./salary";
import { colors } from "./status-colors";

export function ApplicationCounts({ metrics }: {
  metrics: { total: number; active: number; upcoming: ReactNode; offers: number };
}) {
  const cards = [
    { label: "Total applications", value: metrics.total, icon: BriefcaseBusiness },
    { label: "In progress", value: metrics.active, icon: Layers },
    { label: "Upcoming interviews", value: metrics.upcoming, icon: CalendarDays },
    { label: "Offers received", value: metrics.offers, icon: CircleCheck },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {cards.map(({ label, value, icon: Icon }) => (
        <Panel key={label} className="flex flex-col justify-between gap-1">
          <div className="flex flex-col items-start gap-2 text-xs font-semibold text-muted sm:flex-row sm:items-center">
            <Icon size={30} className="metric-icon shrink-0 rounded-lg p-1.5" /> {label}
          </div>
          <strong className="text-2xl font-semibold tracking-tight">{value}</strong>
        </Panel>
      ))}
    </div>
  );
}

export function RecentApplications({ recent }: { recent: ApplicationSummary[] }) {
  return (
    <Panel>
      <h2 className="text-lg font-semibold">Recent applications</h2>
      {!recent.length && <p className="mt-4 text-muted">No submitted applications yet.</p>}
      <ul className="mt-2 divide-y divide-line">
        {recent.map(item => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <div className="wrap-anywhere">
              <strong className="font-medium">{item.role}</strong>
              <p className="text-xs text-muted">{item.company} · {readableDay(item.date)}</p>
            </div>
            <span className="flex items-center gap-2 rounded-full bg-paper px-3 py-1 text-xs">
              <span className={`size-2 rounded-full ${colors[item.status]}`} />{item.status}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
