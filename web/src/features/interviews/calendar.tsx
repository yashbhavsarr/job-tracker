"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Dialog } from "@/components/dialog";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader, Panel, Skeleton } from "@/components/workspace";
import { useTaskDialogs } from "../tasks/dialogs";
import { compareDue, dueLabel, taskView, type Task } from "../tasks/model";
import { dateKey } from "../applications/fields";
import { dateInMonth, groupByDay, monthCells, shiftMonth, validDate, validMonth } from "./calendar-dates";
import { useInterviewClock } from "./clock";
import { useInterviewDialogs } from "./dialogs";
import { localSchedule, period, type Interview, type Position } from "./model";

type Props = {
  month: string;
  positions: Position[];
  interviews: Interview[];
  tasks: Task[];
  defaultMonth: boolean;
  add: boolean;
};

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const mobile = "(max-width: 767px)";

function subscribe(listener: () => void) {
  const media = window.matchMedia(mobile);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function dateLabel(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString(undefined, { dateStyle: "full" });
}

function MonthPicker({ month, close, choose }: {
  month: string; close: () => void; choose: (month: string) => void;
}) {
  return (
    <Dialog title="Choose month and year" close={close}>
      <form className="grid grid-cols-2 gap-3 text-sm" onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const value = String(form.get("year")).padStart(4, "0") + "-" + form.get("month");
        if (validMonth(value)) choose(value);
      }}>
        <label>Month
          <select className="field" name="month" defaultValue={month.slice(5)}>
            {Array.from({ length: 12 }, (_, index) => (
              <option key={index} value={String(index + 1).padStart(2, "0")}>
                {new Date(2024, index, 1).toLocaleDateString(undefined, { month: "long" })}
              </option>
            ))}
          </select>
        </label>
        <label>Year
          <input className="field" type="number" inputMode="numeric" name="year" min={1} max={9999}
            required defaultValue={Number(month.slice(0, 4))} />
        </label>
        <div className="col-span-2 flex flex-wrap justify-end gap-2">
          <button type="button" className="secondary" onClick={close}>Cancel</button>
          <button className="primary" type="submit">Go to month</button>
        </div>
      </form>
    </Dialog>
  );
}

export function InterviewCalendar(props: Props) {
  const now = useInterviewClock();
  const router = useRouter();
  const today = now === null ? null : dateKey(new Date(now));
  const localMonth = today?.slice(0, 7);
  const needsLocalMonth = props.defaultMonth && localMonth && localMonth !== props.month;
  useEffect(() => {
    if (needsLocalMonth) {
      const params = new URLSearchParams(window.location.search);
      params.set("month", localMonth);
      router.replace("/dashboard/calendar?" + params, { scroll: false });
    }
  }, [localMonth, needsLocalMonth, router]);

  if (now === null || !today || needsLocalMonth) return <Skeleton className="h-80" />;
  return <CalendarBoard {...props} today={today} now={now} />;
}

function CalendarBoard({ month, positions, interviews, tasks, add, today, now }: Props & { today: string; now: number }) {
  const narrow = useSyncExternalStore(subscribe, () => window.matchMedia(mobile).matches, () => false);
  const params = useSearchParams();
  const view = params.get("view") ?? (narrow ? "agenda" : "month");
  const agenda = view === "agenda";
  const router = useRouter();
  const date = validDate(params.get("date"));
  const selected = date?.startsWith(month) ? date : today.startsWith(month) ? today : month + "-01";
  const dateInput = useRef<HTMLInputElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [expanded, setExpanded] = useState<string>();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const { dialogs, open, schedule, busy } = useInterviewDialogs(positions, add ? today : undefined);
  const taskActions = useTaskDialogs(positions);
  const byId = new Map(positions.map(position => [position.id, position]));
  const term = query.trim().toLowerCase();
  const interviewsByDay = groupByDay(interviews.filter(item => {
    const position = byId.get(item.applicationId);
    return (filter === "All" || filter === period(item, now))
      && [item.round, position?.company, position?.role].some(value => value?.toLowerCase().includes(term));
  }), month);
  const days = new Map<string, (Interview | Task)[]>(interviewsByDay);
  for (const task of [...tasks].sort(compareDue)) {
    const { date } = localSchedule(task);
    const position = byId.get(task.applicationId ?? "");
    const state = taskView(task, now);
    const group = state === "Today" || state === "Upcoming" ? "Upcoming" : "Past";
    if (!date.startsWith(month + "-") || (filter !== "All" && filter !== group)) continue;
    if (![task.title, position?.company, position?.role].some(value => value?.toLowerCase().includes(term))) continue;
    days.set(date, [...(days.get(date) ?? []), task]);
  }
  const heading = new Date(month + "-01T12:00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" });

  useEffect(() => {
    if (dateInput.current && dateInput.current.value !== selected) dateInput.current.value = selected;
  }, [selected]);

  useEffect(() => {
    if (!add) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("add");
    window.history.replaceState(null, "", url);
  }, [add]);

  function select(day: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("month", day.slice(0, 7));
    url.searchParams.set("date", day);
    url.searchParams.delete("add");
    if (day.startsWith(month)) window.history.replaceState(null, "", url);
    else router.push(url.pathname + url.search, { scroll: false });
  }

  function chooseMonth(value: string) {
    setPickerOpen(false);
    select(dateInMonth(selected, value));
  }

  function changeView(value: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("view", value);
    window.history.replaceState(null, "", url);
  }

  function event(item: Interview | Task, compact = false) {
    if ("title" in item) {
      return (
        <button key={item.id} disabled={taskActions.busy} onClick={() => taskActions.view(item)}
          className="block w-full min-w-0 rounded-md border-l-4 text-sm shadow-xs border-amber-500 bg-paper p-2 text-left text-ink hover:underline">
          <span className="block text-xs font-semibold">Task · {taskView(item, now)}</span>
          <span className={compact ? "block truncate text-xs" : "block text-sm wrap-anywhere"}>{item.title}</span>
          <span className="block text-xs text-muted">{dueLabel(item)}</span>
        </button>
      );
    }
    const position = byId.get(item.applicationId);
    const state = period(item, now);
    const status = item.outcome === "scheduled" ? state : item.outcome;
    const color = state === "Upcoming" ? "border-brand text-brand"
      : state === "Cancelled" ? "border-red-500 text-ink" : "border-muted text-muted";
    const time = localSchedule(item).time || "Date only";
    return (
      <button key={item.id} disabled={busy} onClick={() => open(item, "view")}
        className={"block w-full min-w-0 rounded-md border-l-4 text-sm shadow-xs bg-paper p-2 text-left hover:underline " + color}
        aria-label={[position?.company, item.round, time, status].join(", ")}>
        <span className="block text-xs font-semibold capitalize">{time} · {status}</span>
        <span className={compact ? "block truncate text-xs" : "block text-sm wrap-anywhere"}>{position?.company}</span>
        <span className={compact ? "block truncate text-xs" : "block text-sm wrap-anywhere"}>{item.round}</span>
      </button>
    );
  }

  function dayList(day: string) {
    const items = days.get(day) ?? [];
    return (
      <section key={day} className="min-w-0 space-y-2 border-t border-line py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button className="rounded-lg px-2 py-1 text-left text-sm font-semibold aria-pressed:bg-brand aria-pressed:text-panel" aria-pressed={selected === day}
            onClick={() => select(day)}>
            {dateLabel(day)}{day === today && " · Today"}
          </button>
          <button className="text-sm font-medium text-brand underline" disabled={busy || !positions.length}
            onClick={() => { select(day); schedule(day); }}>Schedule</button>
        </div>
        {items.map(item => event(item))}
        {!items.length && <p className="text-sm text-muted">No interviews or tasks on this date.</p>}
      </section>
    );
  }

  return (
    <>
      <PageHeader title="Calendar" description="Interviews and tasks in your local time zone." />
      {dialogs}
      {taskActions.dialogs}
      {pickerOpen && <MonthPicker month={month} choose={chooseMonth} close={() => setPickerOpen(false)} />}
      <Panel className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {[-1, 1].map(delta => {
              const next = shiftMonth(month, delta);
              return validMonth(next) && (
                <button key={delta} onClick={() => chooseMonth(next)} aria-label={delta < 0 ? "Previous month" : "Next month"}
                  className="grid size-10 place-items-center rounded-xl border border-line hover:bg-paper">
                  {delta < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
                </button>
              );
            })}
            <h2 className="text-lg font-semibold" aria-live="polite">
              <button className="flex min-h-10 items-center gap-1 rounded-xl px-2 hover:bg-paper"
                aria-haspopup="dialog" aria-label={"Choose month and year, " + heading} onClick={() => setPickerOpen(true)}>
                {heading}<ChevronDown size={16} aria-hidden />
              </button>
            </h2>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <button className="secondary" onClick={() => select(today)}>Today</button>
            {["month", "agenda"].map(value => (
              <button key={value} aria-pressed={value === (agenda ? "agenda" : "month")}
                className={value === (agenda ? "agenda" : "month") ? "primary capitalize" : "secondary capitalize"}
                onClick={() => changeView(value)}>{value}</button>
            ))}
          </div>
        </div>
        <div className="my-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input className="field" type="search" aria-label="Search company, position, round or task"
            placeholder="Company, position, round or task" value={query} onChange={event => setQuery(event.target.value)} />
          <select className="field" aria-label="Filter calendar" value={filter} onChange={event => setFilter(event.target.value)}>
            {["All", "Upcoming", "Past", "Cancelled"].map(value => <option key={value}>{value}</option>)}
          </select>
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="min-w-0">Selected date
            <input className="field" type="date" ref={dateInput} defaultValue={selected}
              onChange={event => {
                const day = validDate(event.target.value);
                if (day) select(day);
              }}
              onBlur={event => { if (!validDate(event.target.value)) event.target.value = selected; }} />
          </label>
          {positions.length ? (
            <button className="primary" disabled={busy} onClick={() => schedule(selected)}>Schedule interview</button>
          ) : <Link className="text-brand underline" href="/dashboard/applications?add=1">Add an application to schedule interviews</Link>}
        </div>
        {!days.size && <p className="mb-4 text-sm text-muted" role="status">No matching events this month.</p>}
        {agenda ? (
          <div className="space-y-2">
            {[...new Set([...days.keys(), selected])].sort().map(dayList)}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted">
              {weekdays.map(day => <span key={day}>{day}</span>)}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1">
              {monthCells(month).map((day, index) => {
                if (!day) return <div key={index} aria-hidden />;
                const items = days.get(day) ?? [];
                const count = items.length;
                return (
                  <div key={day} className={"min-w-0 rounded-lg border p-1 md:min-h-24 " +
                    (selected === day ? "border-brand bg-paper" : "border-line")}>
                    <button aria-pressed={selected === day} aria-current={day === today ? "date" : undefined}
                      aria-label={dateLabel(day) + ", " + count + " events"}
                      className={"grid min-h-9 w-full place-items-center rounded-lg text-sm font-semibold " +
                        (day === today ? "bg-lime text-[#173b31]" : "hover:bg-paper")}
                      onClick={() => select(day)}>
                      {Number(day.slice(-2))}
                      {count > 0 && <span className="text-xs md:hidden">{count}</span>}
                    </button>
                    <div className="hidden space-y-1 md:block">
                      {(expanded === day ? items : items.slice(0, 2)).map(item => event(item, true))}
                      {count > 2 && (
                        <button className="text-xs font-medium text-brand underline" aria-expanded={expanded === day}
                          onClick={() => setExpanded(expanded === day ? undefined : day)}>
                          {expanded === day ? "Show less" : "+" + (count - 2) + " more"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4">{dayList(selected)}</div>
          </>
        )}
      </Panel>
    </>
  );
}
