"use client";

import { PageHeader, Panel } from "@/components/workspace";
import { ActivityChart, Distribution, WeeklyGoal } from "@/features/analytics/summary";
import { Funnel } from "@/features/analytics/panels";
import { useDemo } from "@/features/workspace/demo-provider";

export default function AnalyticsPage() {
  const { metrics } = useDemo();
  return (
    <>
      <PageHeader title="Analytics" description="Demo workspace · Submitted applications exclude roles only ever saved." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <h2 className="text-lg font-semibold">Application history</h2>
          <dl className="my-4 grid grid-cols-3 gap-2 text-sm">
            {([["Total applications", metrics.total], ["Reached interview", metrics.interviewed], ["Offers received", metrics.offers]] as const).map(([label, value]) => (
              <div key={label}><dt className="text-muted">{label}</dt><dd className="text-2xl font-semibold">{value}</dd></div>
            ))}
          </dl>
          <Funnel metrics={metrics} />
        </Panel>
        <Distribution />
        <ActivityChart title="Weekly trend" description="Last six weeks · Monday start dates" data={metrics.weeks} />
        <ActivityChart title="Monthly trend" description="Last six months · Including this month" data={metrics.months} />
        <WeeklyGoal />
        <Panel>
          <h2 className="text-lg font-semibold">Applications by company</h2>
          {!metrics.companies.length && <p className="mt-3 text-muted">No companies to show.</p>}
          <ul className="mt-3 divide-y divide-line">
            {metrics.companies.map(([company, count]) => (
              <li key={company} className="flex justify-between gap-2 py-2 text-sm wrap-anywhere">{company}<strong>{count}</strong></li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
