import { Suspense } from "react";
import { Skeleton } from "@/components/workspace";
import { ApplicationManager } from "@/features/applications/manager";
import { Feedback } from "@/features/auth/feedback";
import { readApplications } from "@/server/applications";
import { loadApplication, mutateApplication } from "@/server/application-actions";

type Props = { searchParams: Promise<{ add?: string; capture?: string; application?: string; company?: string }> };

export default function ApplicationsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-80" />}>
      <ApplicationsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ApplicationsContent({ searchParams }: Props) {
  const [params, data] = await Promise.all([searchParams, readApplications()]);
  if (!data) return <Feedback state="error">Could not load applications. Try again later.</Feedback>;
  const initial = params.application ? await loadApplication(params.application, true) : null;
  if (params.application && !initial) return <Feedback state="error">This application is unavailable.</Feedback>;
  return (
    <ApplicationManager company={params.company} key={params.application ?? (params.capture === "1" ? "capture" : params.add ?? "list")} initial={initial ?? undefined} records={data.records} today={data.today} add={params.add === "1"} capture={params.capture === "1"}
      load={loadApplication} mutate={mutateApplication} />
  );
}
