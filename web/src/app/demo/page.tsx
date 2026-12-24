"use client";

import Link from "next/link";
import { BriefcaseBusiness, CalendarDays, CircleCheck, Layers } from "lucide-react";
import { PageHeader, Panel } from "@/components/workspace";
import { ActivityChart, Distribution, WeeklyGoal } from "@/features/analytics/summary";
import { colors } from "@/features/applications/status-colors";
import { useDemo } from "@/features/workspace/demo-provider";

export default function Overview() {
  const { metrics } = useDemo();
  const cards = [
    { label: "Total applications", value: metrics.total, icon: BriefcaseBusiness },
    { label: "In progress", value: metrics.active, icon: Layers },
    { label: "Upcoming interviews", value: metrics.upcoming, icon: CalendarDays },
    { label: "Offers received", value: metrics.offers, icon: CircleCheck },
  ];
  return (
    <>
      <PageHeader title="Overview" description="Demo workspace · All figures and applications are sample data." />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon }) => (
          <Panel key={label} className="flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-muted">
              <Icon size={18} className="text-brand" /> {label}
            </div>
            <strong className="text-3xl font-semibold tracking-tight">{value}</strong>
          </Panel>
        ))}
      </div>
      <nav aria-label="Overview shortcuts" className="my-5 flex flex-wrap gap-4 text-sm font-medium text-brand">
        <Link className="underline" href="/demo/applications">Manage applications</Link>
        <Link className="underline" href="/demo/pipeline">View pipeline</Link>
        <Link className="underline" href="/demo/analytics">View analytics</Link>
      </nav>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ActivityChart title="Application activity" description="Submitted this week" data={metrics.activity} />
        <Distribution />
        <Panel>
          <h2 className="text-lg font-semibold">Recent applications</h2>
          {!metrics.recent.length && <p className="mt-4 text-muted">No submitted applications yet.</p>}
          <ul className="mt-2 divide-y divide-line">
            {metrics.recent.map(item => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="wrap-anywhere">
                  <strong className="font-medium">{item.role}</strong>
                  <p className="text-xs text-muted">{item.company} · {item.date}</p>
                </div>
                <span className="flex items-center gap-2 rounded-full bg-paper px-3 py-1 text-xs">
                  <span className={`size-2 rounded-full ${colors[item.status]}`} />{item.status}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <WeeklyGoal />
      </div>
    </>
  );
}
