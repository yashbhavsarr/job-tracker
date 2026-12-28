"use client";

import { useRecordLink } from "@/hooks/use-record-link";
import { useState } from "react";
import { PageHeader, Panel, Skeleton } from "@/components/workspace";
import { useInterviewClock } from "../interviews/clock";
import { dateKey } from "../applications/fields";
import { useTaskDialogs } from "./dialogs";
import { categories, compareDue, dueLabel, managedTitle, priorities, taskSummary, taskView, views, type Task, type Position } from "./model";

export function TaskWorkspace({ tasks, positions }: { tasks: Task[]; positions: Position[] }) {
  const now = useInterviewClock();
  const actions = useTaskDialogs(positions);
  const [view, setView] = useState("All");
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("");
  const [category, setCategory] = useState("");
  const [application, setApplication] = useState("");
  const [sort, setSort] = useState("due");
  const [page, setPage] = useState(1);

  useRecordLink("add", [{ id: "1" }], () => actions.open({ action: "add", date: dateKey(new Date(now!)) }), now !== null);
  useRecordLink("task", tasks, item => actions.view(item), now !== null);
  if (now === null) return <Skeleton className="h-80" />;
  const { counts } = taskSummary(tasks, now);
  const byId = new Map(positions.map(row => [row.id, row]));
  const visible = tasks.filter(item => {
    const position = byId.get(item.applicationId ?? "");
    return (view === "All" || taskView(item, now) === view)
      && (!priority || item.priority === priority) && (!category || item.category === category)
      && (!application || (item.applicationId ?? "none") === application)
      && [item.title, position?.company, position?.role].some(value => value?.toLowerCase().includes(search.trim().toLowerCase()));
  }).sort((a, b) => sort === "priority" ? priorities.indexOf(b.priority) - priorities.indexOf(a.priority) || compareDue(a, b)
    : sort === "title" ? a.title.localeCompare(b.title) : compareDue(a, b) * (sort === "latest" ? -1 : 1));
  const pages = Math.max(1, Math.ceil(visible.length / 8));
  const current = Math.min(page, pages);

  function filter(label: string, value: string, options: readonly string[], change: (value: string) => void) {
    return (
      <select aria-label={label} className="field" value={value} onChange={event => { change(event.target.value); setPage(1); }}>
        <option value="">All {label.toLowerCase()} options</option>
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <PageHeader title="Tasks" description="Track deadlines and next steps across your applications." />
        <button className="primary mb-4" onClick={() => actions.open({ action: "add", date: dateKey(new Date(now)) })}>Add task</button>
      </div>
      {actions.dialogs}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(["Overdue", "Today", "Upcoming", "Completed"] as const).map(label => (
          <Panel key={label} className="text-sm">
            <p className="text-muted">{label}</p><strong className="text-2xl">{counts[label]}</strong>
          </Panel>
        ))}
      </div>
      <Panel>
        <div className="flex flex-wrap gap-2 text-sm">
          {views.map(value => <button key={value} aria-pressed={view === value} className={view === value ? "primary" : "secondary"}
            onClick={() => { setView(value); setPage(1); }}>{value}</button>)}
        </div>
        <div className="my-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <input type="search" className="field" placeholder="Search tasks" aria-label="Search tasks"
            value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
          {filter("Priority", priority, priorities, setPriority)}
          {filter("Category", category, categories, setCategory)}
          <select className="field" aria-label="Application filter" value={application}
            onChange={event => { setApplication(event.target.value); setPage(1); }}>
            <option value="">All applications</option><option value="none">Standalone</option>
            {positions.map(row => <option value={row.id} key={row.id}>{row.company} · {row.role}</option>)}
          </select>
          <select className="field" aria-label="Sort tasks" value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}>
            <option value="due">Earliest due</option><option value="latest">Latest due</option>
            <option value="priority">Highest priority</option><option value="title">Title A–Z</option>
          </select>
        </div>
        <p role="status" className="text-sm text-muted">{visible.length} of {tasks.length} tasks</p>
        {!visible.length && <p className="py-10 text-center text-muted">
          {tasks.length ? "No tasks match this view or filters." : "Add your first task to plan your next step."}
        </p>}
        <div className="divide-y divide-line">
          {visible.slice((current - 1) * 8, current * 8).map(item => {
            const position = byId.get(item.applicationId ?? "");
            const state = taskView(item, now);
            return (
              <article key={item.id} className="grid grid-cols-1 gap-3 py-4 text-sm wrap-anywhere sm:grid-cols-2 xl:grid-cols-3">
                <div>
                  <button className="text-left font-semibold text-brand underline" disabled={actions.busy}
                    onClick={() => actions.view(item)}>{item.title}</button>
                  <p className="text-muted">{position ? position.company + " · " + position.role : "Standalone"}</p>
                </div>
                <div className={state === "Overdue" ? "border-l-4 border-red-500 pl-3" : ""}>
                  <p>{dueLabel(item)} · <strong>{state}</strong></p>
                  <p className="text-muted"><strong className={item.priority === "high" ? "capitalize text-ink underline decoration-red-500" : "capitalize"}>{item.priority} priority</strong> · {item.category}</p>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 text-brand">
                  <button className="min-h-11 underline" disabled={actions.busy} onClick={() => actions.complete(item)}>
                    {item.completedAt ? "Reopen" : "Complete"}
                  </button>
                  {item.title !== managedTitle && <button className="min-h-11 underline" disabled={actions.busy}
                    onClick={() => actions.view(item, "edit")}>Edit</button>}
                  {!item.completedAt && <button className="min-h-11 underline" disabled={actions.busy}
                    onClick={() => actions.open({ action: "custom", item })}>Postpone</button>}
                  <button className="min-h-11 underline" disabled={actions.busy}
                    onClick={() => actions.open({ action: "delete", item })}>Delete</button>
                </div>
              </article>
            );
          })}
        </div>
        {pages > 1 && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <button className="secondary" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
          <span>Page {current} of {pages}</span>
          <button className="secondary" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
        </div>}
      </Panel>
    </>
  );
}
