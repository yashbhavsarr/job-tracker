import { Suspense } from "react";
import { Skeleton } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { InterviewCalendar } from "@/features/interviews/calendar";
import { validMonth } from "@/features/interviews/calendar-dates";
import { readInterviewWorkspace } from "@/server/interviews";

type Props = { searchParams: Promise<{ month?: string; add?: string }> };

export default function CalendarPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-80" />}>
      <CalendarContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CalendarContent({ searchParams }: Props) {
  const params = await searchParams;
  const data = await readInterviewWorkspace({ month: params.month });
  if (!data?.month) return <Feedback state="error">Could not load the calendar. Try again later.</Feedback>;
  return (
    <InterviewCalendar month={data.month} positions={data.positions} interviews={data.interviews}
      defaultMonth={!validMonth(params.month)} add={params.add === "1"} />
  );
}
