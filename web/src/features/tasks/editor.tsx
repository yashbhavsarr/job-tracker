import { useRef, useState, type FormEvent } from "react";
import { Dialog } from "@/components/dialog";
import { Feedback } from "@/features/auth/feedback";
import { localSchedule, toInstant } from "../interviews/model";
import { categories, priorities, type Position, type Task } from "./model";
import type { TaskChange } from "./validation";

export function TaskEditor({ item, description, positions, initialDate, initialApplication, preset, close, save, busy, error }: {
  item?: Task; description: string; positions: Position[]; initialDate: string; initialApplication?: string;
  preset?: { title: string; requestId: string };
  close: () => void; save: (change: TaskChange) => void; busy: boolean; error: string;
}) {
  const requestId = useRef<string | undefined>(preset?.requestId);
  const [search, setSearch] = useState("");
  const [application, setApplication] = useState(item?.applicationId ?? initialApplication ?? "");
  const [validation, setValidation] = useState("");
  const initial = item ? localSchedule(item) : { date: initialDate, time: "" };
  const options = positions.filter(row => row.id === application ||
    (row.company + " " + row.role).toLowerCase().includes(search.trim().toLowerCase()));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const date = String(form.get("date"));
    const time = String(form.get("time"));
    const at = time && item && initial.time === time && initial.date === date ? item.at : time ? toInstant(date, time) : null;
    if (time && !at) return setValidation("Choose a valid local time.");
    const fields = {
      title: String(form.get("title")), description: String(form.get("description")),
      priority: form.get("priority") as Task["priority"], category: form.get("category") as Task["category"],
      applicationId: application || null, date, at,
    };
    if (!fields.title.trim()) return setValidation("Enter a task title.");
    setValidation("");
    if (item) save({ action: "edit", id: item.id, version: item.updatedAt, fields });
    else {
      requestId.current ??= crypto.randomUUID();
      save({ action: "create", requestId: requestId.current, fields });
    }
  }

  return (
    <Dialog title={item ? "Edit task" : "Add task"} close={close}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <label className="sm:col-span-2">Title
            <input className="field" name="title" required maxLength={120} defaultValue={item?.title ?? preset?.title} />
          </label>
          <label>Category
            <select className="field" name="category" defaultValue={item?.category ?? (preset ? "follow-up" : "general")}>
              {categories.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label>Priority
            <select className="field" name="priority" defaultValue={item?.priority ?? "medium"}>
              {priorities.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label>Due date
            <input className="field" name="date" type="date" required defaultValue={initial.date} />
          </label>
          <label>Time (optional)
            <input className="field" name="time" type="time" defaultValue={initial.time} />
          </label>
          <div className="sm:col-span-2 space-y-2">
            <input type="search" className="field" placeholder="Find company or position" aria-label="Search applications"
              value={search} onChange={event => setSearch(event.target.value)} />
            <select className="field" aria-label="Linked application" value={application} onChange={event => setApplication(event.target.value)}>
              <option value="">No application</option>
              {options.map(row => <option key={row.id} value={row.id}>{row.company} · {row.role}</option>)}
            </select>
          </div>
          <label className="sm:col-span-2">Description
            <textarea rows={3} className="field" name="description" maxLength={4000} defaultValue={description} />
          </label>
          <div className="sm:col-span-2">
            {(validation || error) && <Feedback state="error">{validation || error}</Feedback>}
            <div className="mt-3 flex flex-wrap justify-end gap-3">
              <button type="button" className="secondary" onClick={close}>Cancel</button>
              <button className="primary">{busy ? "Saving…" : "Save task"}</button>
            </div>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
