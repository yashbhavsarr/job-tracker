import { Suspense } from "react";
import { Skeleton } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { requireUser } from "@/server/auth";
import { readApplications } from "@/server/applications";
import { loadResumeChoices } from "@/server/resume-actions";
import { joobleKey } from "@/server/jooble";
import { DiscoverWorkspace } from "@/features/discover/workspace";

async function DiscoverContent() {
  const [user, data, choices] = await Promise.all([requireUser(), readApplications(), loadResumeChoices()]);
  if (!data) return <Feedback state="error">Could not load your applications. Try again later.</Feedback>;
  return <DiscoverWorkspace key={user.id} owner={user.id} choices={choices} records={data.records} today={data.today} joobleEnabled={!!joobleKey()} />;
}

export default function DiscoverPage() {
  return <Suspense fallback={<Skeleton className="h-80" />}><DiscoverContent /></Suspense>;
}
