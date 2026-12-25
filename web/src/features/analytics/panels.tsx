"use client";

import dynamic from "next/dynamic";
import { Panel, Skeleton } from "@/components/workspace";
import type { Status } from "@/types/application";
import { colors } from "../applications/status-colors";

export const ActivityChart = dynamic(() => import("./charts"), {
  ssr: false,
  loading: () => <Skeleton className="h-72" />,
});

export function StatusDistribution({ counts, total, description }: {
  counts: { status: Status; count: number }[];
  total: number;
  description: string;
}) {
  return (
    <Panel>
      <h2 className="text-lg font-semibold">Current status</h2>
      <p className="text-sm text-muted">{description}</p>
      <div aria-hidden className="my-5 flex h-4 overflow-hidden rounded-full bg-line">
        {counts.map(({ status, count }) => (
          <div key={status} className={colors[status]} style={{ flex: count }} />
        ))}
      </div>
      <ul className="space-y-2 text-sm">
        {counts.map(({ status, count }) => (
          <li key={status} className="flex items-center gap-3">
            <span className={`size-3 rounded-full ${colors[status]}`} />{status}
            <strong className="ml-auto font-medium">{count}</strong>
            <span className="w-12 text-right text-muted">{total ? Math.round(count / total * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function Funnel({ metrics }: { metrics: { total: number; interviewed: number; converted: number } }) {
  const funnel = [
    ["Submitted", metrics.total],
    ["Reached interview", metrics.interviewed],
    ["Offer after interview", metrics.converted],
  ] as const;
  return (
    <>
      <h3 className="font-semibold">Conversion funnel</h3>
      <p className="text-sm text-muted">Share of submissions with each recorded milestone in order.</p>
      {metrics.total ? funnel.map(([label, count]) => (
        <div key={label} className="mt-3 text-sm">
          <div className="flex justify-between gap-2"><span>{label}</span><span>{count} · {Math.round(count / metrics.total * 100)}%</span></div>
          <progress className="goal" aria-label={label} value={count} max={metrics.total} />
        </div>
      )) : <p className="mt-4 text-muted">No submissions to analyze.</p>}
    </>
  );
}
