import { Suspense } from "react";
import { Skeleton } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { Library } from "@/features/resumes/library";
import { readLibrary } from "@/server/resumes";

export default function ResumesPage() {
  return <Suspense fallback={<Skeleton className="h-80" />}><LibraryContent /></Suspense>;
}

async function LibraryContent() {
  const data = await readLibrary();
  if (!data) return <Feedback state="error">Could not load your résumés. Try again later.</Feedback>;
  return <Library {...data} />;
}
