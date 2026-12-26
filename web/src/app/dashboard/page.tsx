import Link from "next/link";
import { ApplicationCounts, RecentApplications } from "@/features/applications/overview";
import { weekStart } from "@/features/analytics/metrics";
import { GoalProgress } from "@/components/weekly-goal";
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
  const { records, today } = data;
  const submitted = records.flatMap(item => item.submittedOn ? [{ ...item, date: item.submittedOn }] : []);
  const start = weekStart(today);
  const weekly = submitted.filter(item => item.date >= start && item.date <= today).length;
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
      <Link className="my-5 inline-block text-sm font-medium text-brand underline" href="/dashboard/applications">
        Manage applications
      </Link>
      <div className="grid gap-5 lg:grid-cols-2">
        <RecentApplications recent={recent} />
        {account.goal && <GoalProgress weekly={weekly} goal={account.goal} settings="/dashboard/settings" />}
      </div>
      <UpcomingTasks tasks={tasks} interviews={schedules} />
      <UpcomingInterviews interviews={schedules} positions={records.map(({ id, role, company }) => ({ id, role, company }))} />
    </div>
  );
}
