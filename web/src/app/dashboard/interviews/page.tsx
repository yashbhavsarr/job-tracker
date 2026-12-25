import { Suspense } from "react";
import { Skeleton } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { InterviewWorkspace } from "@/features/interviews/workspace";
import { readInterviewWorkspace } from "@/server/interviews";

export default function InterviewsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-80" />}>
      <InterviewsContent />
    </Suspense>
  );
}

async function InterviewsContent() {
  const data = await readInterviewWorkspace();
  if (!data) return <Feedback state="error">Could not load interviews. Try again later.</Feedback>;
  return <InterviewWorkspace {...data} />;
}
