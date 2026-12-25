import { Dialog } from "@/components/dialog";
import type { Application } from "@/types/application";

export function Details({ item, close, edit, remove, demo }: {
  demo: boolean; item: Application; close: () => void; edit: () => void; remove: () => void;
}) {
  const salary = [item.salaryMin, item.salaryMax].filter(Boolean).map(value => "$" + Number(value).toLocaleString("en-US")).join(" – ");
  const fields = [
    ["Company", item.company], ["Status", item.status], ["Location", item.location],
    ["Work mode", item.mode], ["Salary (USD)", salary], [item.status === "Saved" ? "Saved" : "Applied", item.date],
    ["Follow-up", item.followUp], ["Interview", item.interviewDate],
    ["Job description", item.description], ["Notes", item.notes],
  ];
  return (
    <Dialog title={item.role} close={close}>
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        {fields.map(([label, value], index) => (
          <div key={label} className={index >= 8 ? "sm:col-span-2" : ""}>
            <dt className="text-muted">{label}</dt>
            <dd className="whitespace-pre-wrap wrap-anywhere">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      {item.url && <a className="mt-4 block wrap-anywhere text-brand underline" href={item.url} target="_blank" rel="noopener noreferrer">{item.url}</a>}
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
              {demo ? change.date : new Date(change.date).toLocaleString(undefined, {
                dateStyle: "medium", timeStyle: "medium",
              })}
            </time>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button className="secondary" onClick={remove}>Delete</button>
        <button className="primary" onClick={edit}>Edit application</button>
      </div>
    </Dialog>
  );
}
