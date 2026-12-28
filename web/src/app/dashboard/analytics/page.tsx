import { Advanced, Productivity } from "@/features/analytics/advanced";
import { Suspense } from "react";
import Link from "next/link";
import { Info } from "lucide-react";
import { PageHeader, Panel, Skeleton } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { ActivityChart, Funnel, StatusDistribution } from "@/features/analytics/panels";
import { ranges, type Range } from "@/features/analytics/metrics";
import { readAccount } from "@/server/account";
import { readAnalytics } from "@/server/analytics";

type Props = { searchParams: Promise<{ range?: string }> };

export default function AnalyticsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-80" />}>
      <AnalyticsContent searchParams={searchParams} />
    </Suspense>
  );
}

function Metric({ id, label, value, definition }: {
  id: string; label: string; value: string | number; definition: string;
}) {
  return (
    <div className="relative min-w-0 bg-panel px-3 py-2 sm:px-4">
      <div className="group">
        <button className="flex min-h-9 w-full items-center justify-between gap-1 text-left text-xs font-semibold text-muted"
          aria-describedby={id} aria-label={label + " definition"}>
          {label} <Info size={16} aria-hidden className="shrink-0" />
        </button>
        <span role="tooltip" id={id} className="absolute inset-x-2 top-full z-10 hidden rounded-xl border border-line bg-panel p-3 text-sm shadow-lg group-hover:block group-focus-within:block">
          {definition}
        </span>
      </div>
      <strong className="block text-2xl font-semibold tracking-tight">{value}</strong>
    </div>
  );
}

function percent(value: number | null) {
  return value === null ? "—" : value + "%";
}

async function AnalyticsContent({ searchParams }: Props) {
  const params = await searchParams;
  const range: Range = ranges.find(value => value === params.range) ?? "30";
  const account = await readAccount();
  const metrics = await readAnalytics(range, account.goal ?? null);
  if (!metrics) return <Feedback state="error">Could not load analytics. Try again later.</Feedback>;

  return (
    <>
      <PageHeader title="Analytics" description="Filter by application date. Milestones include all recorded changes for those applications." />
      <nav aria-label="Application date range" className="mb-5 flex flex-wrap gap-2 text-sm">
        {ranges.map(value => (
          <Link key={value} href={"/dashboard/analytics?range=" + value} prefetch={false}
            aria-current={range === value ? "page" : undefined}
            className={range === value ? "primary" : "secondary"}>
            {value === "all" ? "All time" : "Last " + value + " days"}
          </Link>
        ))}
      </nav>
      {!metrics.total && <p role="status" className="mb-5 text-muted">No submitted applications in this period.</p>}
      <div className="grid grid-cols-2 gap-px rounded-card border border-line bg-line shadow-xs lg:grid-cols-4 [&>div:first-child]:rounded-tl-card [&>div:last-child]:rounded-br-card">
        <Metric id="total" label="Total applications" value={metrics.total}
          definition="Distinct applications with an application date in this period. Saved-only roles are excluded." />
        <Metric id="interviews" label="Interviews" value={metrics.interviewed}
          definition="Applications with a recorded Interview status, counted once even after multiple interviews." />
        <Metric id="offers" label="Offers" value={metrics.offers}
          definition="Applications that reached Offer at least once, including offers later declined or withdrawn." />
        <Metric id="rejections" label="Rejections" value={metrics.rejected}
          definition="Applications that reached Rejected at least once, regardless of their current status." />
        <Metric id="response" label="Response rate" value={percent(metrics.responseRate)}
          definition="Applications that reached Screening, Interview, Offer or Rejected, divided by all submissions. A dash means no submissions." />
        <Metric id="interview-rate" label="Interview conversion" value={percent(metrics.advanced.interviewRate)}
          definition="Applications that reached Interview divided by all submissions." />
        <Metric id="rejection-rate" label="Rejection rate" value={percent(metrics.advanced.rejectionRate)}
          definition="Applications that reached Rejected divided by all submissions." />
        <Metric id="conversion" label="Offer conversion" value={percent(metrics.conversionRate)}
          definition="Applications with an Offer after an Interview, divided by applications that reached Interview. A dash means no interviews." />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel><Funnel metrics={metrics} /></Panel>
        <StatusDistribution counts={metrics.counts} total={metrics.total}
          description="Current status of submissions in this period." />
        {metrics.total > 0 && (
          <ActivityChart title="Application activity" data={metrics.activity}
            description={range === "all" ? "Submissions by month" : range === "7" ? "Daily submissions" : "Submissions by seven-day period · Start dates shown"} />
        )}
        <Productivity data={metrics.productivity} />
      </div>
      <Advanced data={metrics.advanced} metrics={metrics} comparison={range !== "all"} />
    </>
  );
}
