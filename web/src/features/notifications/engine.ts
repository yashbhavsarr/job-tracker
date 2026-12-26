export const labels = {
  "follow-up": "Application follow-up",
  preparation: "Interview preparation",
  "post-interview": "Post-interview follow-up",
  stale: "Stale application",
  overdue: "Overdue task",
};
export type Category = keyof typeof labels;
export const categories = Object.keys(labels) as Category[];
export type Preferences = { enabled: Category[]; followUpDays: number; staleDays: number };
export const defaults: Preferences = { enabled: categories, followUpDays: 7, staleDays: 14 };

type Application = {
  id: string; role: string; company: string; status: string; applied_on: string | null;
};
type Event = { application_id: string; event_no: number; changed_at: string; new_status: string };
type Interview = {
  id: string; application_id: string; outcome: string; round_name: string; reminder_revision: number;
  scheduled_on: string | null; scheduled_at: string | null; completed_at: string | null;
};
type Task = {
  id: string; application_id: string | null; category: string; title: string;
  due_at: string | null; due_on: string; completed_at: string | null; reminder_revision: number;
};
export type State = { occurrence_key: string; is_read: boolean; dismissed: boolean; snoozed_until: string | null };
export type Reminder = {
  key: string; category: Category; description: string; timestamp: string; day: string;
  href: string; applicationId?: string; read: boolean; requestId?: string;
};
export type Sources = {
  applications: Application[]; history: Event[]; interviews: Interview[]; tasks: Task[];
};

const dayMs = 86_400_000;
export function calendar(zone: string) {
  const format = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
  const day = (instant: number) => format.format(instant);
  function midnight(date: string, offset: number) {
    // Find the first instant of the target local day, including DST changes.
    const target = Date.parse(date) + offset * dayMs;
    const wanted = new Date(target).toISOString().slice(0, 10);
    let lo = target - 2 * dayMs, hi = target + 2 * dayMs;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (day(mid) < wanted) lo = mid;
      else hi = mid;
    }
    return hi;
  }
  return { day, midnight };
}

export function derive(sources: Sources, preferences: Preferences, now: number, zone: string) {
  const { day } = calendar(zone);
  const today = day(now);
  const age = (date: string) => (Date.parse(today) - Date.parse(date)) / dayMs;
  const localDay = (value: string) => value.length === 10 ? value : day(Date.parse(value));
  const enabled = new Set(preferences.enabled);
  const result = new Map<string, Reminder>();
  const positions = new Map(sources.applications.map(app => [app.id, app]));
  const followUps = new Set<string>(), preparation = new Set<string>();
  const contacted = new Map<string, number>();
  const latest = new Map<string, Event>(), responded = new Set<string>();
  const completed = new Map<string, Interview>(), upcoming = new Set<string>();

  function add(category: Category, key: string, description: string, timestamp: string, href: string, applicationId?: string) {
    if (enabled.has(category)) result.set(key, {
      key, category, description, timestamp, href, applicationId, day: localDay(timestamp), read: false,
    });
  }
  for (const task of sources.tasks) {
    const id = task.application_id;
    if (task.completed_at) {
      if (id && task.category === "follow-up") {
        contacted.set(id, Math.max(contacted.get(id) ?? 0, Date.parse(task.completed_at)));
      }
      continue;
    }
    if (id && task.category === "follow-up") followUps.add(id);
    if (id && task.category === "interview preparation") preparation.add(id);
    if (task.due_at ? Date.parse(task.due_at) < now : task.due_on < today) {
      add("overdue", "task:" + task.id + ":" + task.reminder_revision, task.title,
        task.due_at ?? task.due_on, "/dashboard/tasks?task=" + task.id);
    }
  }
  for (const event of sources.history) {
    const id = event.application_id;
    if (event.event_no > (latest.get(id)?.event_no ?? 0)) latest.set(id, event);
    if (["screening", "interview", "offer", "rejected"].includes(event.new_status)) responded.add(id);
  }

  for (const round of sources.interviews) {
    const id = round.application_id;
    const app = positions.get(id);
    if (!app || !["applied", "screening", "interview"].includes(app.status) || round.outcome === "cancelled") continue;
    const schedule = round.scheduled_at ?? round.scheduled_on;
    if (round.outcome === "scheduled" && schedule) {
      const start = Date.parse(schedule);
      const near = round.scheduled_at ? start >= now && start <= now + dayMs : [-1, 0].includes(age(schedule));
      if (round.scheduled_at ? start >= now : schedule >= today) {
        upcoming.add(id);
      }
      if (near && !preparation.has(id)) {
        add("preparation", "interview:" + round.id + ":" + round.reminder_revision,
          round.round_name + " · " + app.company + " · " + app.role, schedule, "/dashboard/interviews?interview=" + round.id);
      }
    } else if (round.completed_at && ["completed", "passed", "failed"].includes(round.outcome)) {
      const previous = completed.get(id);
      if (!previous || Date.parse(round.completed_at) > Date.parse(previous.completed_at!)) completed.set(id, round);
    }
  }

  for (const app of positions.values()) {
    const id = app.id, event = latest.get(id), round = completed.get(id);
    if (!["applied", "screening", "interview"].includes(app.status) || followUps.has(id) || upcoming.has(id)) continue;
    const contact = contacted.get(id) ?? 0;
    const changed = event ? Date.parse(event.changed_at) : 0;
    const finished = round?.completed_at ? Date.parse(round.completed_at) : 0;
    const description = app.company + " · " + app.role;
    const href = "/dashboard/applications?application=" + id;
    if (round?.completed_at && finished > changed && finished > contact && enabled.has("post-interview")) {
      if (age(day(finished)) >= 3) {
        add("post-interview", "round:" + round.id + ":" + round.reminder_revision,
          description + " · " + round.round_name, round.completed_at, href, id);
      }
      continue;
    }
    if (!event || event.new_status !== app.status) continue;
    const initial = event.event_no === 1 && app.status === "applied" && app.applied_on;
    const timestamp = contact > Math.max(changed, finished) ? new Date(contact).toISOString()
      : finished > changed ? round!.completed_at! : initial || event.changed_at;
    const days = age(localDay(timestamp));
    const key = "application:" + id + ":" + event.event_no
      + (contact > Math.max(changed, finished) ? ":" + id + ":" + contact
        : finished > changed ? ":" + round!.id + ":" + round!.reminder_revision : "");
    if (days >= preferences.staleDays && enabled.has("stale")) {
      add("stale", key, description + " · " + days + " days without progress", timestamp, href, id);
    } else if (app.status === "applied" && !responded.has(id) && !round && !contact && days >= preferences.followUpDays) {
      add("follow-up", key, description + " · " + days + " days without a response", timestamp, href, id);
    }
  }
  return [...result.values()].sort((a, b) => b.day.localeCompare(a.day) || b.timestamp.localeCompare(a.timestamp) || a.key.localeCompare(b.key));
}

export function visible(reminders: Reminder[], states: State[], now: number) {
  const byKey = new Map(states.map(state => [state.occurrence_key, state]));
  return reminders.flatMap(item => {
    const state = byKey.get(item.key);
    if (state?.dismissed || (state?.snoozed_until && Date.parse(state.snoozed_until) > now)) return [];
    return [{ ...item, read: Boolean(state?.is_read) }];
  });
}
