import { readableDay, salaryRange } from "./salary";
import { useSyncExternalStore } from "react";
import { ApplicationTasks } from "../tasks/application-tasks";
import { Dialog } from "@/components/dialog";
import { SubmissionPanel } from "./submission-panel";
import { compareSchedule, formatOf, scheduleLabel } from "../interviews/model";
import type { Application } from "@/types/application";

const subscribe = () => () => {};

export function Details({ item, close, edit, remove, demo, schedule, refresh, duplicate, today }: {
  today: string; duplicate: () => void; demo: boolean; refresh: () => void; schedule: () => void; item: Application; close: () => void; edit: () => void; remove: () => void;
}) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const salary = salaryRange(item.salaryMin, item.salaryMax, item.currency);
  const fields = [
    ["Company", item.company], ["Status", item.status], ["Location", item.location],
    ...(!demo ? [["Source", item.source || "Unknown"]] : []),
    ["Work mode", item.mode], ["Salary (" + (item.currency ?? "INR") + ")", salary || "—"], [item.status === "Saved" ? "Saved" : "Applied", readableDay(item.date)],
    ...(demo ? [] : [["Recruiter", item.contact ? [item.contact.name, item.contact.email].filter(Boolean).join(" · ") : "—"]]),
    ["Follow-up", item.followUp], ...(demo ? [["Interview", item.interviewDate]] : []),
    ["Job description", item.description], ["Notes", item.notes],
  ];
  return (
    <Dialog title={item.role} close={close}>
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        {fields.map(([label, value], index) => (
          <div key={label} className={index >= fields.length - 2 ? "sm:col-span-2" : ""}>
            <dt className="text-muted">{label}</dt>
            <dd className="whitespace-pre-wrap wrap-anywhere">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      {item.url && /^https?:\/\/[^/@\s]+(?:[/?#]|$)/i.test(item.url) && <a className="mt-4 block wrap-anywhere text-brand underline" href={item.url} target="_blank" rel="noopener noreferrer">{item.url}</a>}
      {!demo && item.status === "Saved" && item.updatedAt && <div className="mt-5">
        <SubmissionPanel key={item.id + ":" + item.updatedAt} record={{ id: item.id, status: item.status, updatedAt: item.updatedAt,
          submittedOn: item.submittedOn ?? null, url: item.url }} today={today} onUpdate={refresh} />
      </div>}
      {!demo && item.linkedResume && (
        <section className="mt-5 text-sm wrap-anywhere">
          <h3 className="font-semibold">Linked résumé</h3>
          <p>{item.linkedResume.name} · v{item.linkedResume.version}</p>
          <div className="mt-2 flex gap-4 text-brand">
            <a href={"/dashboard/resumes/file?id=" + item.linkedResume.id} target="_blank" rel="noopener noreferrer" className="underline">Preview</a>
            <a href={"/dashboard/resumes/file?id=" + item.linkedResume.id + "&download=1"} className="underline">Download</a>
          </div>
        </section>
      )}
      {!demo && (
        <section className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Interviews</h3>
            <button className="secondary text-sm" onClick={schedule}>Schedule interview</button>
          </div>
          {!item.rounds?.length && <p className="mt-2 text-sm text-muted">No interviews yet.</p>}
          <ul className="divide-y divide-line text-sm wrap-anywhere">
            {item.rounds?.slice().sort(compareSchedule).map(round => (
              <li key={round.id} className="py-3">
                <p className="font-medium">{round.round} · {round.outcome}</p>
                <p className="text-muted">{scheduleLabel(round)} · {formatOf(round)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!demo && <ApplicationTasks position={item} tasks={item.tasks ?? []} refresh={refresh} />}
      <h3 className="mt-5 font-semibold">Status history</h3>
      {!item.history.length && <p className="mt-2 text-sm text-muted">No recorded status changes.</p>}
      <ol className="mt-2 space-y-3 text-sm">
        {item.history.map((change, index) => (
          <li key={index} className="border-l-2 border-line pl-3">
            <p className="font-medium">
              {change.previous === null ? "Created → " : change.previous && change.previous + " → "}
              {change.status}
            </p>
            <time className="text-muted" dateTime={change.date}>
              {demo ? change.date : new Date(change.date).toLocaleString(hydrated ? undefined : "en-US", {
                dateStyle: "medium", timeStyle: "medium",
                timeZone: hydrated ? undefined : "UTC",
              })}
            </time>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        {!demo && <button className="secondary" onClick={duplicate}>Duplicate application</button>}
        <button className="secondary" onClick={remove}>Delete</button>
        <button className="primary" onClick={edit}>Edit application</button>
      </div>
    </Dialog>
  );
}
