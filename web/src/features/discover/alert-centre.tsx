"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, ExternalLink } from "lucide-react";
import type { ApplicationSummary } from "@/types/application";
import { alertLimit, alertPosting, alertNeedsReview, changeAlerts, reviewAlerts, thresholds, trackedAlert, unreadAlerts, type AlertAction, type AlertPreferences, type AlertState } from "./alerts";
import { useAlertClock, useAlertStorage } from "./alert-storage";
import { boardKey, type Board, type Feed, type Job } from "./model";
import type { Profile } from "./recommendations";

const formatTime = (value: number) => new Date(value).toLocaleString();

export function JobAlertBadge({ owner }: { owner: string }) {
  const { state } = useAlertStorage(owner);
  const now = useAlertClock();
  const count = unreadAlerts(state, now);
  return count ? <span title={count + " unread job alerts"} className="ml-auto rounded-full bg-lime px-2 py-0.5 text-xs font-semibold text-[#173b31]">
    <span aria-hidden>{count}</span><span className="sr-only">{count} unread job alerts</span>
  </span> : null;
}

export function AlertCentre({ state, error, update, profile, boards, feeds, indexedJobs, joobleAvailable, records, loading, refresh, apply, capture }: {
  state: AlertState; error: string; update: (transform: (state: AlertState) => AlertState) => Promise<boolean>;
  profile: Profile; boards: Board[]; feeds: Feed[]; indexedJobs: Job[]; joobleAvailable: boolean; records: ApplicationSummary[];
  loading: boolean; refresh: () => void; apply: (job: Job) => void; capture: (job: Job) => void;
}) {
  const now = useAlertClock();
  const [view, setView] = useState<"all" | "unread" | "snoozed" | "review">("unread");
  const [limit, setLimit] = useState(10);
  const [confirmClear, setConfirmClear] = useState(false);
  const hasProfile = !!(profile.skills.length || profile.role);
  const unread = unreadAlerts(state, now);
  const snoozed = state.alerts.filter(alert => !alertNeedsReview(alert, now) && alert.snoozedUntil > now).length;
  const review = state.alerts.filter(alert => alertNeedsReview(alert, now)).length;
  const visible = state.alerts.filter(alert => view === "review" ? alertNeedsReview(alert, now) : !alertNeedsReview(alert, now) && (view === "snoozed" ? alert.snoozedUntil > now :
    alert.snoozedUntil <= now && (view === "all" || !alert.read)));
  const selected = new Set(boards.map(boardKey));
  if (joobleAvailable) selected.add("Jooble:India");
  const current = new Map([...feeds.filter(feed => !feed.error && selected.has(boardKey(feed.board))).flatMap(feed => feed.jobs),
    ...(joobleAvailable ? indexedJobs : [])].filter(job => !job.expiresAt || job.expiresAt > now).map(job => [job.id, job] as const));

  function preference<K extends keyof AlertPreferences>(key: K, value: AlertPreferences[K]) {
    void update(current => {
      if (current.preferences[key] === value) return current;
      const next = { ...current, preferences: { ...current.preferences, [key]: value } };
      return key === "enabled" ? next : reviewAlerts(next);
    });
  }
  function dispatch(action: AlertAction) {
    return update(current => changeAlerts(current, action, Date.now()));
  }

  return <section id="job-alerts" aria-label="Personalized job alerts" className="scroll-mt-4 rounded-card border border-line bg-panel p-4 sm:p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Bell size={20} className="text-brand" aria-hidden />
        <h2 className="font-semibold">Job alerts</h2>
        {unread > 0 && <span className="rounded-full bg-lime px-2 py-0.5 text-xs font-semibold text-[#173b31]">{unread} unread</span>}
      </div>
      <button className="secondary" type="button" disabled={loading || (!boards.length && !joobleAvailable) || !state.preferences.enabled || !hasProfile} onClick={refresh}>{loading ? "Checking…" : "Check for alerts"}</button>
    </div>
    <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={state.preferences.enabled}
      onChange={e => preference("enabled", e.target.checked)} /> Enable personalized job alerts</label>
    <p className="text-sm text-muted">Check for alerts scans your connected boards and, if configured with a saved role, the first page of Jooble India. Only your role and location are sent to Jooble. Your inbox stays in this browser.</p>
    <details className="rounded-xl border border-line p-3 text-sm">
      <summary className="cursor-pointer font-medium">Matching preferences</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <label className="text-sm">Minimum skill coverage<select className="field" value={state.preferences.minCoverage}
        onChange={e => preference("minCoverage", thresholds.find(n => n === Number(e.target.value)) ?? 50)}>
        {thresholds.map(n => <option key={n} value={n}>{n}%</option>)}
      </select></label>
      <div className="space-y-2 text-sm self-center">
        <label className="flex items-start gap-2"><input type="checkbox" checked={state.preferences.roleOnly}
          onChange={e => preference("roleOnly", e.target.checked)} /> Include preferred-role matches when skill coverage is unavailable</label>
        <label className="flex items-start gap-2"><input type="checkbox" checked={state.preferences.strongOnly}
          onChange={e => preference("strongOnly", e.target.checked)} /> Strong profile matches only</label>
        <label className="flex items-start gap-2"><input type="checkbox" checked={state.preferences.requirePreferences}
          onChange={e => preference("requirePreferences", e.target.checked)} /> Require all filled role, location, work mode and experience preferences</label>
      </div>
      </div>
    </details>
    {!hasProfile && <p className="rounded-xl bg-paper p-3 text-sm text-muted">Save skills or a preferred role in your recommendation profile to receive matching alerts.</p>}
    {!boards.length && !joobleAvailable && <p className="text-sm text-muted">Add an employer board or configure India search and save a preferred role.</p>}
    {error && <p role="alert" className="text-sm">{error}</p>}
    {state.scan ? <div aria-label="Latest alert digest" className="rounded-xl border border-line bg-paper p-3 text-sm space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">{state.scan.added} new {state.scan.added === 1 ? "alert" : "alerts"} in latest check</p>
        <time className="text-xs text-muted" dateTime={new Date(state.scan.at).toISOString()}>{formatTime(state.scan.at)}</time>
      </div>
      <p className="text-muted">{state.scan.checked} sources checked{state.scan.failed ? " · " + state.scan.failed + " unavailable" : ""}{state.scan.limited ? " · " + state.scan.limited + " limited feeds" : ""}</p>
      {state.scan.failed > 0 && <p className="text-muted">Results may be incomplete. Existing alerts have been retained.</p>}
      {state.scan.dropped > 0 && <p className="text-muted">{state.scan.dropped} more matches were not added because the inbox is full. Mark older alerts read or dismiss them, then refresh.</p>}
      <p className="text-xs text-muted">{state.lastSuccess ? "Last successful check: " + formatTime(state.lastSuccess) : "No successful source check yet."}</p>
    </div> : <p className="text-sm text-muted">{state.preferences.enabled ? "No alert check yet. Refresh jobs to start your inbox." : "Alerts are off. Enable them to receive a digest on your next refresh."}</p>}
    {!state.preferences.enabled && state.alerts.length > 0 && <p className="text-xs text-muted">Alerts are paused. Your existing inbox is still available.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-2" aria-label="Alert filter">
        {([["unread", "Unread (" + unread + ")"], ["all", "All active"], ["snoozed", "Snoozed (" + snoozed + ")"], ["review", "Review (" + review + ")"]] as const).map(([value, label]) =>
          <button key={value} type="button" className={view === value ? "primary" : "secondary"} aria-pressed={view === value}
            onClick={() => { setView(value); setLimit(10); }}>{label}</button>)}
      </div>
      <button className="text-sm text-brand underline disabled:opacity-50" type="button" disabled={!unread} onClick={() => void dispatch({ type: "read-all" })}>Mark all read</button>
    </div>
    {review > 0 && <p className="rounded-lg bg-paper p-3 text-sm text-muted">Older or nonmatching alerts are kept in Review, not counted as unread. Refresh jobs to recheck available postings.</p>}
    {!visible.length && <p className="py-3 text-center text-sm text-muted">{view === "review" ? "No alerts awaiting review." : view === "snoozed" ? "No snoozed alerts." : view === "unread" ? "No unread job alerts." : "No active job alerts."}</p>}
    {visible.length > 0 && <ul className="divide-y divide-line">
      {visible.slice(0, limit).map(alert => {
        const posting = alertPosting(alert.id);
        const tracked = trackedAlert(alert.id, records);
        const job = current.get(alert.id);
        return <li key={alert.id} className="py-3 space-y-2 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <div className="min-w-0"><p className="text-xs text-muted wrap-anywhere">{alert.company} · {alert.board.split(":")[0]}</p>
              <h3 className="font-semibold wrap-anywhere">{alert.role}</h3>
              <p className="text-muted wrap-anywhere">{alert.location || "Location unknown"} · {alert.mode || "Work mode unknown"}</p>
            </div>
            <span className="self-start rounded-lg bg-paper px-2 py-1 text-xs text-muted">{alertNeedsReview(alert, now) ? "Needs review" : alert.score === null ? "Role match" : alert.score + "% skill coverage"}</span>
          </div>
          {!alertNeedsReview(alert, now) && <p className="text-xs text-muted">{alert.tier === "strong" ? "Strong profile match · " : alert.tier === "review" ? "Potential match · " : ""}{alert.matched ? alert.matched + " matched skills" + (alert.signals.length ? " · " : "") : ""}{alert.signals.join(" · ")}</p>}
          <p className="text-xs text-muted">First found {formatTime(alert.firstSeen)} · Last seen {formatTime(alert.lastSeen)}{!selected.has(alert.board) ? " · Source unavailable or removed" : !job ? " · Refresh to check availability" : ""}</p>
          {alert.snoozedUntil > now && <p className="text-xs text-muted">Snoozed until {formatTime(alert.snoozedUntil)}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {posting && <a className="secondary inline-flex items-center gap-1" href={posting.url} target="_blank" rel="noopener noreferrer">View posting <ExternalLink size={14} aria-hidden /></a>}
            {tracked ? <Link className="secondary" href={"/dashboard/applications?application=" + tracked.id}>Tracked · {tracked.status}</Link> :
              job && !alertNeedsReview(alert, now) && <button className="secondary" type="button" onClick={() => { void dispatch({ type: "read", id: alert.id }); if (job.origin) capture(job); else apply(job); }}>{job.origin ? "Capture application" : "Apply & track"}</button>}
            {!alertNeedsReview(alert, now) && <button className="text-brand underline" type="button" onClick={() => void dispatch({ type: alert.read ? "unread" : "read", id: alert.id })}>{alert.read ? "Mark unread" : "Mark read"}</button>}
            {!alertNeedsReview(alert, now) && <button className="text-brand underline" type="button" onClick={() => void dispatch({ type: alert.snoozedUntil > now ? "unsnooze" : "snooze", id: alert.id })}>{alert.snoozedUntil > now ? "Unsnooze" : "Snooze 1 day"}</button>}
            <button className="text-brand underline" type="button" onClick={() => void dispatch({ type: "dismiss", id: alert.id })}>Dismiss</button>
          </div>
        </li>;
      })}
    </ul>}
    {visible.length > limit && <button className="secondary" type="button" onClick={() => setLimit(n => n + 10)}>Show more alerts</button>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
      <p>{state.alerts.length}/{alertLimit} retained · First found is not the original publication date. Scores are rechecked against your profile on refresh.</p>
      {confirmClear ? <div className="flex items-center flex-wrap gap-2"><span>Clear inbox and duplicate history?</span>
        <button className="secondary" type="button" onClick={() => setConfirmClear(false)}>Cancel</button>
        <button className="secondary" type="button" onClick={async () => { if (await dispatch({ type: "clear" })) setConfirmClear(false); }}>Confirm clear</button></div> :
        <button className="text-brand underline" type="button" onClick={() => setConfirmClear(true)}>Clear alert history</button>}
    </div>
  </section>;
}
