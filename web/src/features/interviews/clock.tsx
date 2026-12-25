"use client";

import { useSyncExternalStore } from "react";
import { upcomingInterviews } from "./calendar-dates";
import type { Interview } from "./model";

function subscribe(listener: () => void) {
  const interval = window.setInterval(listener, 30000);
  return () => window.clearInterval(interval);
}

export function useInterviewClock() {
  return useSyncExternalStore(subscribe, () => Math.floor(Date.now() / 30000) * 30000, () => null);
}

export function UpcomingCount({ schedules }: { schedules: Interview[] }) {
  const now = useInterviewClock();
  if (now === null) return "…";
  return upcomingInterviews(schedules, now).length;
}
