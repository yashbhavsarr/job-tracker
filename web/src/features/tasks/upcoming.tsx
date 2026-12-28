"use client";

import Link from "next/link";
import { Panel, Skeleton } from "@/components/workspace";
import { dateKey } from "../applications/fields";
import { localSchedule, type Interview } from "../interviews/model";
import { useInterviewClock } from "../interviews/clock";
import { useTaskDialogs } from "./dialogs";
import { compareDue, dueLabel, taskSummary, taskView, type Task } from "./model";

export function UpcomingTasks({ tasks, interviews }: { tasks: Task[] | null; interviews: Interview[] | null }) {
  const now = useInterviewClock();
  const actions = useTaskDialogs([]);
  const summary = tasks && now !== null ? taskSummary(tasks, now) : null;
  const today = now === null ? "" : dateKey(new Date(now));
  const dueToday = tasks?.filter(task => localSchedule(task).date === today).sort(compareDue) ?? [];
  const rounds = interviews?.filter(item => localSchedule(item).date === today);
  const next = summary?.actionable.filter(task => localSchedule(task).date !== today) ?? [];
  const listed = [...dueToday.slice(0, 5), ...next];
  return (
    <Panel className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Today</h2>
        <Link href="/dashboard/tasks" className="text-sm font-medium text-brand underline">View all tasks</Link>
      </div>
      {actions.dialogs}
      {!tasks ? <p role="alert">Could not load tasks.</p> : !summary || now === null ? <Skeleton className="mt-3 h-16" /> : (
        <>
          <div className="mt-2 flex flex-wrap rounded-lg bg-paper p-2 gap-x-4 gap-y-1 text-sm text-muted">
            {rounds ? <Link className="text-brand underline" href="/dashboard/interviews">
              {rounds.length} scheduled {rounds.length === 1 ? "interview" : "interviews"}
            </Link> : <span>Interviews unavailable</span>}
            <span>{dueToday.length} pending today</span>
            <span>{summary.counts.Overdue} overdue</span>
          </div>
          {rounds?.map(item => (
            <Link key={item.id} className="mt-2 block text-sm text-brand underline wrap-anywhere"
              href={"/dashboard/interviews?interview=" + item.id}>
              {item.round} · {localSchedule(item).time || "Date only"}
            </Link>
          ))}
          <h3 className="mt-4 font-semibold">Tasks</h3>
          {!summary.actionable.length && <p className="mt-3 text-sm text-muted">No pending tasks.</p>}
          <ul className="divide-y divide-line">
            {listed.map(task => (
              <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 wrap-anywhere">
                  <p className="font-semibold">{task.title}</p>
                  <p className="text-muted">{dueLabel(task)} · {taskView(task, now)}</p>
                </div>
                <button className="secondary" disabled={actions.busy} aria-label={"Complete " + task.title}
                  onClick={() => actions.complete(task)}>Complete</button>
              </li>
            ))}
          </ul>
          {dueToday.length > 5 && <Link className="text-sm text-brand underline" href="/dashboard/tasks">
            View {dueToday.length - 5} more due today
          </Link>}
        </>
      )}
    </Panel>
  );
}
