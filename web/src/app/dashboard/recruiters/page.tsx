import { Suspense } from "react";
import { Skeleton } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { RecruiterDirectory } from "@/features/recruiters/directory";
import { readDirectory } from "@/server/recruiters";

export default function RecruitersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-80" />}>
      <RecruitersContent />
    </Suspense>
  );
}

async function RecruitersContent() {
  const data = await readDirectory();
  if (!data) return <Feedback state="error">Could not load recruiters. Try again later.</Feedback>;
  return <RecruiterDirectory {...data} />;
}
