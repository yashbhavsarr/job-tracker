"use client";

import Link from "next/link";
import { ApplicationCounts, RecentApplications } from "@/features/applications/overview";
import { PageHeader } from "@/components/workspace";
import { ActivityChart, Distribution, WeeklyGoal } from "@/features/analytics/summary";
import { useDemo } from "@/features/workspace/demo-provider";

export default function Overview() {
  const { metrics } = useDemo();
  return (
    <>
      <PageHeader title="Overview" description="Demo workspace · All figures and applications are sample data." />
      <ApplicationCounts metrics={metrics} />
      <nav aria-label="Overview shortcuts" className="my-5 flex flex-wrap gap-4 text-sm font-medium text-brand">
        <Link className="underline" href="/demo/applications">Manage applications</Link>
        <Link className="underline" href="/demo/pipeline">View pipeline</Link>
        <Link className="underline" href="/demo/analytics">View analytics</Link>
      </nav>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ActivityChart title="Application activity" description="Submitted this week" data={metrics.activity} />
        <Distribution />
        <RecentApplications recent={metrics.recent} />
        <WeeklyGoal />
      </div>
    </>
  );
}
