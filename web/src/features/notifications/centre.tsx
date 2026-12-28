"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CalendarClock, ClipboardList, Hourglass, Mail, MessageSquare } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { Panel } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { useTaskDialogs } from "@/features/tasks/dialogs";
import { updateNotification, type Interaction } from "@/server/notification-actions";
import type { Notifications } from "@/server/notifications";
import { categories, labels } from "./engine";

const icons = {
  "follow-up": Mail, preparation: CalendarClock, "post-interview": MessageSquare, stale: Hourglass, overdue: ClipboardList,
};
const snoozes = [[1, "Tomorrow"], [3, "3 days"], [7, "Next week"]] as const;
const pageSize = 10;

export function NotificationBell({ data }: { data: Notifications }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const zone = data?.zone;
  useEffect(() => {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && local !== zone) {
      document.cookie = "jobtrack-zone=" + encodeURIComponent(local) + "; Path=/dashboard; SameSite=Lax";
      router.refresh();
    }
  }, [router, zone]);
  const unread = data?.items.filter(item => !item.read).length;
  return (
    <>
      <button className="relative grid size-10 place-items-center rounded-xl text-muted hover:bg-paper"
        aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
        aria-label={unread === undefined ? "Notifications unavailable" : "Notifications, " + unread + " unread"}>
        <Bell size={20} aria-hidden />
        {!!unread && <span className="absolute top-0 right-0 rounded-full bg-lime px-1 text-xs font-bold text-[#173b31]">
          {unread > 99 ? "99+" : unread}
        </span>}
      </button>
      {open && <Dialog title="Notifications" close={() => setOpen(false)}>
        <NotificationList data={data} close={() => setOpen(false)} />
        <Link className="mt-4 inline-block text-brand underline" href="/dashboard/notifications" onClick={() => setOpen(false)}>
          View all notifications
        </Link>
      </Dialog>}
    </>
  );
}

export function NotificationList({ data, close }: { data: Notifications; close?: () => void }) {
  const [unread, setUnread] = useState(false);
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const toolbar = useRef<HTMLDivElement>(null);
  const tasks = useTaskDialogs(data?.positions ?? []);
  if (!data) return <Feedback state="error">Could not load notifications. Refresh to retry.</Feedback>;
  const count = data.items.filter(item => !item.read).length;
  const filtered = data.items.filter(item => (!unread || !item.read) && (!category || item.category === category));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const items = close ? filtered.slice(0, 4) : filtered.slice((current - 1) * pageSize, current * pageSize);
  function change(input: Interaction) {
    if (input.action === "dismiss" || input.action === "snooze" || unread) toolbar.current?.focus();
    setError("");
    start(async () => {
      try { setError(await updateNotification(input) ?? ""); }
      catch { setError("Could not update notifications. Try again."); }
    });
  }
  return (
    <div className="min-w-0 wrap-anywhere">
      <div ref={toolbar} tabIndex={-1} className="flex flex-wrap items-center gap-3 text-sm">
        {!close && <>
          {["All", "Unread"].map((view, index) => (
            <button key={view} aria-pressed={unread === Boolean(index)} className="secondary aria-pressed:bg-lime aria-pressed:text-[#173b31]"
              onClick={() => { setUnread(Boolean(index)); setPage(1); }}>{view}</button>
          ))}
          <select aria-label="Notification category" className="field max-w-full sm:w-auto" value={category}
            onChange={event => { setCategory(event.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {categories.map(key => <option key={key} value={key}>{labels[key]}</option>)}
          </select>
        </>}
        <span className="text-muted" role="status">{count} unread</span>
        <button className="min-h-10 text-brand underline disabled:opacity-50" disabled={busy || !count}
          onClick={() => change({ action: "all" })}>Mark all read</button>
      </div>
      {error && <Feedback state="error">{error}</Feedback>}
      {tasks.dialogs}
      {!items.length && <p className="py-6 text-sm text-muted">
        {data.items.length ? "No matching notifications." : "You’re all caught up."}
      </p>}
      {items.map((item, index) => {
        const Icon = icons[item.category];
        return (
          <div key={item.key}>
            {items[index - 1]?.day !== item.day && <h2 className="mt-4 text-sm font-semibold text-muted">
              {item.day === data.today ? "Today" : item.day}
            </h2>}
            <article className="border-b border-line py-3 text-sm">
              <div className="flex items-start gap-2">
                <Icon size={34} className="metric-icon mt-0.5 shrink-0 rounded-lg p-2" aria-hidden />
                <div>
                  <Link className="font-semibold text-brand underline" href={item.href} onClick={close}>{labels[item.category]}</Link>
                  {!item.read && <span className="ml-2 rounded-full bg-lime px-2 text-xs text-[#173b31]">Unread</span>}
                  <p className="mt-1">{item.description}</p>
                  <time className="text-muted" dateTime={item.timestamp}>
                    {item.timestamp.length === 10 ? item.day : new Intl.DateTimeFormat("en-GB", {
                      dateStyle: "medium", timeStyle: "short", timeZone: data.zone,
                    }).format(new Date(item.timestamp))}
                  </time>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 text-brand">
                <button className="min-h-10 underline" disabled={busy}
                  onClick={() => change({ action: item.read ? "unread" : "read", key: item.key })}>
                  {item.read ? "Mark unread" : "Mark read"}
                </button>
                <select className="min-h-10 max-w-full rounded-lg bg-paper px-2" aria-label="Snooze" value="" disabled={busy}
                  onChange={event => {
                    const choice = snoozes.find(([days]) => String(days) === event.target.value);
                    if (choice) change({ action: "snooze", key: item.key, days: choice[0] });
                  }}>
                  <option value="">Snooze</option>
                  {snoozes.map(([days, text]) => <option value={days} key={days}>{text}</option>)}
                </select>
                <button className="min-h-10 underline" disabled={busy}
                  onClick={() => change({ action: "dismiss", key: item.key })}>Dismiss</button>
                {item.requestId && <button className="min-h-10 underline" disabled={busy || tasks.busy}
                  onClick={() => tasks.open({
                    action: "add", date: data.today, applicationId: item.applicationId,
                    preset: { title: ("Follow up · " + item.description).slice(0, 120), requestId: item.requestId! },
                  })}>Create follow-up task</button>}
              </div>
            </article>
          </div>
        );
      })}
      {!close && pages > 1 && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        <button className="secondary" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
        <span>Page {current} of {pages}</span>
        <button className="secondary" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
      </div>}
    </div>
  );
}

export function NotificationCentre({ data }: { data: Notifications }) {
  return <Panel><NotificationList data={data} /></Panel>;
}
