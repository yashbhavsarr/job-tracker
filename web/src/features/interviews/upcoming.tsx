"use client";

import Link from "next/link";
import { Panel, Skeleton } from "@/components/workspace";
import { dateKey } from "../applications/fields";
import { upcomingInterviews, relativeDay } from "./calendar-dates";
import { useInterviewClock } from "./clock";
import { localSchedule, scheduleLabel, type Interview, type Position } from "./model";

export function UpcomingInterviews({ interviews, positions }: { interviews: Interview[] | null; positions: Position[] }) {
  const now = useInterviewClock();
  const byId = new Map(positions.map(item => [item.id, item]));
  const upcoming = now !== null && interviews ? upcomingInterviews(interviews, now).slice(0, 5) : [];
  const today = now === null ? "" : dateKey(new Date(now));
  return (
    <Panel className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Upcoming interviews</h2>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Link href="/dashboard/calendar" className="font-medium text-brand underline">View calendar</Link>
          <Link href="/dashboard/calendar?add=1" className="secondary">Schedule interview</Link>
        </div>
      </div>
      {!interviews ? <p role="alert" className="mt-4 text-muted">Could not load interviews. Try opening the calendar.</p>
        : now === null ? <Skeleton className="mt-4 h-16" />
        : !upcoming.length ? <p className="mt-4 text-sm text-muted">No upcoming interviews. Schedule a round for an application.</p>
        : (
          <ul className="mt-3 ml-1 border-l-2 border-line">
            {upcoming.map(item => {
              const position = byId.get(item.applicationId);
              return (
                <li key={item.id} className="relative flex flex-wrap items-center pl-4 before:absolute before:-left-1.5 before:size-2.5 before:rounded-full before:bg-brand gap-x-3 gap-y-2 py-3 text-sm wrap-anywhere">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="font-semibold">{position?.company} · {position?.role}</p>
                    <p className="text-muted">{item.round}</p>
                  </div>
                  <div className="rounded-lg bg-paper px-2 py-1 text-xs">
                    <p className="font-medium">{relativeDay(localSchedule(item).date, today)}</p>
                    <time className="text-muted" dateTime={item.at ?? item.date ?? undefined}>{scheduleLabel(item)}</time>
                  </div>
                  {/^https?:\/\//i.test(item.url) && (
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand underline">
                      Join meeting
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </Panel>
  );
}
