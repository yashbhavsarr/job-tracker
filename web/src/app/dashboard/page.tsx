import { Productivity } from "@/features/analytics/advanced";
import { readProductivity } from "@/server/analytics";
import Link from "next/link";
import { ApplicationCounts, RecentApplications } from "@/features/applications/overview";
import { Feedback } from "@/features/auth/feedback";
import { UpcomingTasks } from "@/features/tasks/upcoming";
import { readDashboardTasks } from "@/server/tasks";
import { UpcomingCount } from "@/features/interviews/clock";
import { UpcomingInterviews } from "@/features/interviews/upcoming";
import { readUpcomingInterviews } from "@/server/interviews";
import { readApplications } from "@/server/applications";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/workspace";
import { readAccount } from "@/server/account";

type DashboardProps = { searchParams: Promise<{ welcome?: string }> };

export default function DashboardPage({ searchParams }: DashboardProps) {
  return (
    <Suspense fallback={<Skeleton className="h-48" />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DashboardContent({ searchParams }: DashboardProps) {
  const [{ welcome }, account, data, schedules, tasks] = await Promise.all([
    searchParams, readAccount(), readApplications(true), readUpcomingInterviews(), readDashboardTasks(),
  ]);
  if (!data) return <Feedback state="error">Could not load applications. Try again later.</Feedback>;
  const { records } = data;
  const submitted = records.flatMap(item => item.submittedOn ? [{ ...item, date: item.submittedOn }] : []);
  const metrics = {
    total: submitted.length,
    active: records.filter(item => ["Applied", "Screening", "Interview"].includes(item.status)).length,
    upcoming: schedules ? <UpcomingCount schedules={schedules} /> : "—",
    offers: records.filter(item => item.receivedOffer).length,
  };
  const recent = submitted.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);

  return (
    <div className="wrap-anywhere">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <PageHeader title={(welcome === "1" ? "Welcome, " : "Hello, ") + account.name} description="Your personal workspace" />
        <Link className="primary mb-4" href="/dashboard/applications?add=1">Add application</Link>
      </div>
      <ApplicationCounts metrics={metrics} />
      <Link className="my-2 inline-block text-sm font-medium text-brand underline" href="/dashboard/applications">
        Manage applications
      </Link>
      <div className="grid gap-4 lg:grid-cols-2">
        <RecentApplications recent={recent} />
        <Suspense fallback={<Skeleton className="h-24" />}>
          <Activity dates={submitted.map(item => item.date)} goal={account.goal ?? null} />
        </Suspense>
        <UpcomingTasks tasks={tasks} interviews={schedules} />
        <UpcomingInterviews interviews={schedules} positions={records.map(({ id, role, company }) => ({ id, role, company }))} />
      </div>
    </div>
  );
}

async function Activity({ dates, goal }: { dates: string[]; goal: number | null }) {
  const data = await readProductivity(dates, goal);
  return data ? <Productivity data={data} compact /> : <Feedback state="error">Could not load weekly activity.</Feedback>;
}
