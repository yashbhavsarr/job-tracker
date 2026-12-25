import { Suspense } from "react";
import { Skeleton } from "@/components/workspace";
import { ApplicationManager } from "@/features/applications/manager";
import { Feedback } from "@/features/auth/feedback";
import { readApplications } from "@/server/applications";
import { loadApplication, mutateApplication } from "@/server/application-actions";

export default function PipelinePage() {
  return (
    <Suspense fallback={<Skeleton className="h-80" />}>
      <PipelineContent />
    </Suspense>
  );
}

async function PipelineContent() {
  const data = await readApplications();
  if (!data) return <Feedback state="error">Could not load applications. Try again later.</Feedback>;
  return (
    <ApplicationManager pipeline records={data.records} today={data.today}
      load={loadApplication} mutate={mutateApplication} />
  );
}
