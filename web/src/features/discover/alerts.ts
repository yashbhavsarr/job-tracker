import type { ApplicationSummary } from "@/types/application";
import { postingIdentity } from "../applications/posting-identity";
import { boardKey, type Board, type Feed, type Job } from "./model";
import { matchJob, type Profile } from "./recommendations";

export const alertLimit = 100;
export const seenLimit = 2000;
export const snoozeDay = 24 * 60 * 60 * 1000;
export const thresholds = [25, 50, 75, 100] as const;
export type AlertPreferences = { enabled: boolean; minCoverage: typeof thresholds[number]; roleOnly: boolean; requirePreferences: boolean };
export type JobAlert = {
  id: string; board: string; company: string; role: string; location: string; mode?: Job["mode"];
  score: number | null; matched: number; signals: string[]; review: boolean;
  firstSeen: number; lastSeen: number; read: boolean; snoozedUntil: number;
};
export type Scan = { at: number; checked: number; failed: number; limited: number; added: number; dropped: number };
export type AlertState = { preferences: AlertPreferences; seen: string[]; alerts: JobAlert[]; scan: Scan | null; lastSuccess: number };
export const defaultAlertPreferences: AlertPreferences = { enabled: false, minCoverage: 50, roleOnly: true, requirePreferences: false };
export const emptyAlerts: AlertState = { preferences: defaultAlertPreferences, seen: [], alerts: [], scan: null, lastSuccess: 0 };

const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const stamp = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000 ? value : 0;
const bounded = (value: unknown, max: number) => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max ? value : 0;
const text = (value: unknown) => typeof value === "string" ? value.slice(0, 120).replace(/\p{Cc}/gu, " ").trim() : "";
const signalNames = ["Preferred role", "Preferred location", "Preferred work mode", "Preferred experience"];

// Construct links from canonical IDs rather than trusting URLs in local storage.
export function alertPosting(id: unknown): { url: string; board: string } | null {
  if (typeof id !== "string" || id.length > 200) return null;
  const gh = /^greenhouse:([A-Za-z0-9_-]{1,100}):([0-9]{1,25})$/.exec(id);
  if (gh && gh[1].toLowerCase() !== "internal") return { url: "https://job-boards.greenhouse.io/" + gh[1] + "/jobs/" + gh[2], board: "Greenhouse:" + gh[1] };
  const lever = /^lever:(jobs\.lever\.co|jobs\.eu\.lever\.co):([A-Za-z0-9_-]{1,100}):([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(id);
  if (lever && lever[2].toLowerCase() !== "internal") return { url: "https://" + lever[1] + "/" + lever[2] + "/" + lever[3], board: (lever[1] === "jobs.eu.lever.co" ? "Lever EU:" : "Lever:") + lever[2] };
  return null;
}

function parsePreferences(value: unknown): AlertPreferences {
  const data = object(value);
  const minCoverage = thresholds.find(threshold => threshold === data.minCoverage) ?? defaultAlertPreferences.minCoverage;
  return { enabled: data.enabled === true, minCoverage, roleOnly: data.roleOnly !== false, requirePreferences: data.requirePreferences === true };
}

function parseAlert(value: unknown): JobAlert | null {
  const row = object(value);
  const posting = alertPosting(row.id);
  if (typeof row.id !== "string" || !posting || row.board !== posting.board) return null;
  const company = text(row.company), role = text(row.role);
  const firstSeen = stamp(row.firstSeen), lastSeen = stamp(row.lastSeen);
  if (!company || !role || !firstSeen || lastSeen < firstSeen) return null;
  const mode = row.mode === "Remote" || row.mode === "Hybrid" || row.mode === "On-site" ? row.mode : undefined;
  const score = typeof row.score === "number" && Number.isInteger(row.score) && row.score >= 0 && row.score <= 100 ? row.score : null;
  return { id: row.id, board: posting.board, company, role, location: text(row.location), mode, score,
    matched: bounded(row.matched, 200), signals: signalNames.filter(name => Array.isArray(row.signals) && row.signals.includes(name)),
    firstSeen, lastSeen, read: row.read === true, snoozedUntil: stamp(row.snoozedUntil), review: row.review !== false };
}

export function parseAlerts(raw: string): AlertState {
  if (raw.length > 500000) return emptyAlerts;
  try {
    const state = object(JSON.parse(raw));
    const alerts: JobAlert[] = [];
    for (const value of Array.isArray(state.alerts) ? state.alerts.slice(0, alertLimit) : []) {
      const alert = parseAlert(value);
      if (alert && !alerts.some(existing => existing.id === alert.id)) alerts.push(alert);
    }
    const seen = [...new Set([...alerts.map(alert => alert.id),
      ...(Array.isArray(state.seen) ? state.seen.slice(0, seenLimit).filter((id): id is string => typeof id === "string" && !!alertPosting(id)) : [])])].slice(0, seenLimit);
    const scan = object(state.scan);
    const at = stamp(scan.at);
    return { preferences: parsePreferences(state.preferences), seen, alerts,
      scan: at ? { at, checked: bounded(scan.checked, 3), failed: bounded(scan.failed, 3), limited: bounded(scan.limited, 3),
        added: bounded(scan.added, 300), dropped: bounded(scan.dropped, 300) } : null, lastSuccess: stamp(state.lastSuccess) };
  } catch { return emptyAlerts; }
}

export function alertMatch(job: Job, profile: Profile, prefs: AlertPreferences) {
  const match = matchJob(job, profile);
  const preferences = Number(!!profile.role) + Number(!!profile.location) + Number(!!profile.mode) + Number(!!profile.experience);
  if (!match.relevant || (prefs.requirePreferences && match.signals.length !== preferences)) return null;
  const skillMatch = match.score !== null && match.score >= prefs.minCoverage && match.evidence;
  // Do not bypass a known low skill score by matching just a location or title.
  const roleMatch = prefs.roleOnly && match.score === null && match.signals.includes("Preferred role");
  return skillMatch || roleMatch ? match : null;
}

export function trackedAlert(id: string, records: ApplicationSummary[]) {
  return records.find(record => record.postingIdentity === id) ?? records.find(record => postingIdentity(record.url ?? "") === id);
}

// Merge only verified successful feeds for the currently selected boards. An
// unavailable or truncated feed never implies a job has closed.
export function mergeAlertScan(state: AlertState, feeds: Feed[], boards: Board[], profile: Profile, records: ApplicationSummary[], now: number, requestFailed = false): AlertState {
  if (!state.preferences.enabled || !boards.length) return state;
  const selected = new Set(boards.map(boardKey));
  const visited = new Set<string>();
  const current = new Map<string, Job>();
  let checked = 0, limited = 0;
  if (!requestFailed) for (const feed of feeds) {
    const key = boardKey(feed.board);
    if (!selected.has(key) || visited.has(key) || feed.error || !feed.fetchedAt) continue;
    visited.add(key); checked++; if (feed.limited) limited++;
    for (const job of feed.jobs.slice(0, 100)) {
      const posting = alertPosting(job.id);
      if (posting?.board === key && job.board === key && postingIdentity(job.url) === job.id && !current.has(job.id)) current.set(job.id, job);
    }
  }
  const seen = new Set(state.seen);
  const alerts = state.alerts.filter(alert => !trackedAlert(alert.id, records)).map(alert => {
    const job = current.get(alert.id);
    if (!job) return alert;
    const match = alertMatch(job, profile, state.preferences);
    return match ? { ...alert, role: job.role, company: job.company, location: job.location, mode: job.mode,
      score: match.score, matched: match.matched.length, signals: match.signals, review: false, lastSeen: Math.max(now, alert.lastSeen) } :
      { ...alert, review: true, lastSeen: Math.max(now, alert.lastSeen) };
  });
  for (const alert of state.alerts) seen.add(alert.id);
  const candidates: JobAlert[] = [];
  for (const [id, job] of current) {
    if (seen.has(id) || trackedAlert(id, records)) continue;
    const match = alertMatch(job, profile, state.preferences);
    if (!match) continue;
    const alert = parseAlert({ id, board: job.board, company: job.company, role: job.role, location: job.location, mode: job.mode,
      score: match.score, matched: match.matched.length, signals: match.signals, firstSeen: now, lastSeen: now, review: false });
    if (alert) candidates.push(alert);
  }
  candidates.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.signals.length - a.signals.length || a.id.localeCompare(b.id));
  // Never evict a snoozed or unread alert in favor of a new alert if room can
  // be made by an older read alert instead. Bound the inbox and the ledger.
  const pending = alerts.filter(alert => !alert.review && (!alert.read || alert.snoozedUntil > now));
  const read = alerts.filter(alert => !alert.review && alert.read && alert.snoozedUntil <= now);
  const review = alerts.filter(alert => alert.review);
  const accepted = candidates.slice(0, Math.max(0, alertLimit - pending.length));
  const next = [...accepted, ...pending, ...read, ...review].slice(0, alertLimit).sort((a, b) => b.firstSeen - a.firstSeen);
  const recent = [...next.map(alert => alert.id), ...accepted.map(alert => alert.id),
    ...[...current.keys()].filter(id => seen.has(id)), ...state.seen, ...state.alerts.map(alert => alert.id)];
  return { ...state, alerts: next, seen: [...new Set(recent)].slice(0, seenLimit),
    lastSuccess: checked ? Math.max(now, state.lastSuccess) : state.lastSuccess,
    scan: { at: now, checked, failed: selected.size - checked, limited, added: accepted.length, dropped: candidates.length - accepted.length } };
}

// Stored alerts do not contain posting descriptions. After a profile or
// matching preference change, request fresh evidence rather than reusing scores.
export function reviewAlerts(state: AlertState): AlertState {
  return { ...state, alerts: state.alerts.map(alert => ({ ...alert, review: true })) };
}

export function unreadAlerts(state: AlertState, now: number) {
  return state.alerts.filter(alert => !alert.review && !alert.read && alert.snoozedUntil <= now).length;
}

export type AlertAction = { type: "read" | "unread" | "snooze" | "unsnooze" | "dismiss"; id: string } | { type: "read-all" | "clear" };
export function changeAlerts(state: AlertState, action: AlertAction, now: number): AlertState {
  if (action.type === "clear") return { ...emptyAlerts, preferences: state.preferences };
  if (action.type === "read-all") return { ...state, alerts: state.alerts.map(alert => !alert.review && alert.snoozedUntil <= now ? { ...alert, read: true } : alert) };
  if (!("id" in action)) return state;
  if (action.type === "dismiss") return { ...state, alerts: state.alerts.filter(alert => alert.id !== action.id),
    seen: [...new Set([...(alertPosting(action.id) ? [action.id] : []), ...state.seen])].slice(0, seenLimit) };
  return { ...state, alerts: state.alerts.map(alert => {
    if (alert.id !== action.id) return alert;
    if (action.type === "snooze") return { ...alert, read: false, snoozedUntil: now + snoozeDay };
    if (action.type === "unsnooze") return { ...alert, snoozedUntil: 0 };
    return { ...alert, read: action.type === "read" };
  }) };
}
