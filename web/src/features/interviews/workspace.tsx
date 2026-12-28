"use client";

import { useRecordLink } from "@/hooks/use-record-link";
import { useState } from "react";
import Link from "next/link";
import { PageHeader, Panel, Skeleton } from "@/components/workspace";
import { useInterviewDialogs } from "./dialogs";
import { useInterviewClock } from "./clock";
import { compareSchedule, formatOf, outcomes, period, scheduleLabel, type Interview, type Position } from "./model";

export function InterviewWorkspace({ positions, interviews }: { positions: Position[]; interviews: Interview[] }) {
  const now = useInterviewClock();
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState("All");
  const [outcome, setOutcome] = useState("");
  const [reverse, setReverse] = useState(false);
  const { dialogs, open, schedule, busy } = useInterviewDialogs(positions);
  useRecordLink("interview", interviews, item => open(item, "view"), now !== null);
  const byId = new Map(positions.map(row => [row.id, row]));

  const term = query.trim().toLowerCase();
  const visible = now === null ? [] : interviews.filter(item => {
    const position = byId.get(item.applicationId);
    return (phase === "All" || period(item, now) === phase) && (!outcome || item.outcome === outcome)
      && [position?.company, position?.role, item.round].some(value => value?.toLowerCase().includes(term));
  }).sort((a, b) => compareSchedule(a, b) * (reverse ? -1 : 1));

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <PageHeader title="Interviews" description="Manage rounds for your applications. Times are shown in your local time zone." />
        <button className="primary mb-4 disabled:opacity-50" disabled={busy || !positions.length}
          onClick={() => schedule()}>
          Schedule interview
        </button>
      </div>
      {dialogs}
      <Panel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <input className="field" type="search" aria-label="Search company, position or round"
            placeholder="Company, position or round" value={query} onChange={event => setQuery(event.target.value)} />
          <select className="field" aria-label="Interview period" value={phase} onChange={event => setPhase(event.target.value)}>
            {["All", "Upcoming", "Past", "Cancelled"].map(value => <option key={value}>{value}</option>)}
          </select>
          <select className="field" aria-label="Outcome" value={outcome} onChange={event => setOutcome(event.target.value)}>
            <option value="">All outcomes</option>
            {outcomes.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
          <select className="field" aria-label="Sort by interview date" value={reverse ? "desc" : "asc"}
            onChange={event => setReverse(event.target.value === "desc")}>
            <option value="asc">Earliest first</option>
            <option value="desc">Latest first</option>
          </select>
        </div>
        {now === null ? <Skeleton className="mt-5 h-48" /> : (
          <>
            <p role="status" className="my-4 text-sm text-muted">{visible.length} of {interviews.length} interviews</p>
            {!visible.length && <div className="py-10 text-center text-muted">
              {!positions.length ? <Link className="text-brand underline" href="/dashboard/applications?add=1">Add an application to schedule an interview.</Link>
                : !interviews.length ? "No interviews yet. Schedule your first round."
                : "No interviews match these filters."}
            </div>}
            <div className="divide-y divide-line">
              {visible.map(item => {
                const position = byId.get(item.applicationId);
                return (
                  <article key={item.id} className="grid grid-cols-1 items-center gap-3 px-2 py-3 text-sm wrap-anywhere sm:grid-cols-2 xl:grid-cols-4">
                    <div>
                      <h2 className="font-semibold">{position?.role}</h2>
                      <p className="text-muted">{position?.company}</p>
                    </div>
                    <div>
                      <p className="font-medium">{item.round}</p>
                      <p className="text-muted">{formatOf(item)}</p>
                    </div>
                    <div>
                      <time className="block rounded-lg bg-paper px-2 py-1 font-semibold text-brand" dateTime={item.at ?? item.date ?? undefined}>{scheduleLabel(item)}</time>
                      <p className="text-muted">{period(item, now)} · {item.outcome}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-brand">
                      <button className="min-h-11 underline" disabled={busy} aria-label={"View " + item.round + " at " + position?.company}
                        onClick={() => open(item, "view")}>View</button>
                      <button className="min-h-11 underline" disabled={busy} aria-label={(item.outcome === "scheduled" ? "Edit or reschedule " : "Edit ") + item.round + " at " + position?.company}
                        onClick={() => open(item, "edit")}>{item.outcome === "scheduled" ? "Edit / reschedule" : "Edit"}</button>
                      {item.outcome === "scheduled" && <button className="min-h-11 underline" disabled={busy}
                        aria-label={"Cancel " + item.round + " at " + position?.company} onClick={() => open(item, "cancel")}>Cancel</button>}
                      <button className="min-h-11 underline" disabled={busy} aria-label={"Delete " + item.round + " at " + position?.company}
                        onClick={() => open(item, "delete")}>Delete</button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
