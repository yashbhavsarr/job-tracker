"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { Panel, Skeleton } from "@/components/workspace";
import { useDemo } from "../workspace/demo-provider";
import { colors } from "../applications/status-colors";

export const ActivityChart = dynamic(() => import("./charts"), {
  ssr: false,
  loading: () => <Skeleton className="h-72" />,
});

export function Distribution() {
  const { metrics, records } = useDemo();
  return (
    <Panel>
      <h2 className="text-lg font-semibold">Current status</h2>
      <p className="text-sm text-muted">All {records.length} records, including saved roles</p>
      <div aria-hidden className="my-5 flex h-4 overflow-hidden rounded-full bg-line">
        {metrics.counts.map(({ status, count }) => (
          <div key={status} className={colors[status]} style={{ flex: count }} />
        ))}
      </div>
      <ul className="space-y-2 text-sm">
        {metrics.counts.map(({ status, count }) => (
          <li key={status} className="flex items-center gap-3">
            <span className={`size-3 rounded-full ${colors[status]}`} />{status}
            <strong className="ml-auto font-medium">{count}</strong>
            <span className="w-12 text-right text-muted">{records.length ? Math.round(count / records.length * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function WeeklyGoal() {
  const { metrics: { weekly }, goal } = useDemo();
  return (
    <Panel>
      <h2 className="text-lg font-semibold">Weekly application goal</h2>
      <p className="mt-5 text-3xl font-semibold">{weekly} <span className="text-base text-muted">of {goal}</span></p>
      <progress aria-label="Weekly applications" value={Math.min(weekly, goal)} max={goal} className="goal my-4 block" />
      <p className="text-sm text-muted">{weekly >= goal ? "Goal reached this week." : goal - weekly + " more applications to reach the sample goal."}</p>
      <Link href="/demo/settings" className="mt-4 inline-block text-sm font-medium text-brand underline">Adjust goal</Link>
    </Panel>
  );
}
