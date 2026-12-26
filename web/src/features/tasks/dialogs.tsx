"use client";

import { useRef, useState } from "react";
import { Confirm, Dialog } from "@/components/dialog";
import { Feedback } from "@/features/auth/feedback";
import { loadTaskDescription, mutateTask } from "@/server/task-actions";
import { dateKey } from "../applications/fields";
import { localSchedule, toInstant } from "../interviews/model";
import { dueLabel, managedTitle, postpone, type Position, type Task } from "./model";
import { TaskEditor } from "./editor";
import type { TaskChange } from "./validation";

type Modal =
  | { action: "add"; date: string; applicationId?: string; preset?: { title: string; requestId: string } }
  | { action: "view" | "edit"; item: Task; description: string }
  | { action: "delete" | "custom"; item: Task };

export function useTaskDialogs(positions: Position[], onSaved?: () => void) {
  const [dialog, setDialog] = useState<Modal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const locked = useRef(false);

  function open(next: Modal | null) {
    if (locked.current) return;
    setError("");
    setSuccess("");
    setDialog(next);
  }

  async function view(item: Task, action: "view" | "edit" = "view") {
    if (locked.current) return;
    open(null);
    locked.current = true;
    setBusy(true);
    try {
      const description = await loadTaskDescription(item.id, item.updatedAt);
      if (description === null) setError("Task unavailable. Try again.");
      else setDialog({ action, item, description });
    } catch {
      setError("Could not load the task. Try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function save(change: TaskChange) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await mutateTask(change);
      if (result.error) setError(result.error);
      else {
        setDialog(null);
        setSuccess(change.action === "delete" ? "Task deleted." : "Task saved.");
        onSaved?.();
      }
    } catch {
      setError("Could not confirm the change. Check your tasks before retrying.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function complete(item: Task) {
    void save({ action: item.completedAt ? "reopen" : "complete", id: item.id, version: item.updatedAt });
  }

  function move(item: Task, days: number) {
    const due = postpone(item, dateKey(new Date()), days);
    if (!due) return setError("This time is unavailable. Choose a different date.");
    void save({ action: "postpone", id: item.id, version: item.updatedAt, ...due });
  }

  const feedback = error && <Feedback state="error">{error}</Feedback>;
  const dialogs = (
    <>
      {!dialog && feedback}
      {!dialog && busy && <Feedback state="loading">Working…</Feedback>}
      {success && <Feedback state="success">{success}</Feedback>}
      {(dialog?.action === "add" || dialog?.action === "edit") && (
        <TaskEditor positions={positions} item={dialog.action === "edit" ? dialog.item : undefined}
          description={dialog.action === "edit" ? dialog.description : ""}
          initialDate={dialog.action === "add" ? dialog.date : ""}
          preset={dialog.action === "add" ? dialog.preset : undefined}
          initialApplication={dialog.action === "add" ? dialog.applicationId : undefined}
          save={save} close={() => open(null)} busy={busy} error={error} />
      )}
      {dialog?.action === "view" && (
        <Dialog title={dialog.item.title} close={() => open(null)}>
          <div className="space-y-3 text-sm wrap-anywhere">
            <p>{dueLabel(dialog.item)} · {dialog.item.priority} · {dialog.item.category}</p>
            {dialog.item.applicationId && <p>{positions.find(row => row.id === dialog.item.applicationId)?.role}</p>}
            {dialog.item.completedAt && <p>Completed {new Date(dialog.item.completedAt).toLocaleString()}</p>}
            <p className="whitespace-pre-wrap">{dialog.description || "No description."}</p>
            {dialog.item.title === managedTitle && <p className="text-muted">Managed by the application’s follow-up date.</p>}
            {feedback}
            <div className="flex flex-wrap gap-2">
              <button className="primary" disabled={busy} onClick={() => complete(dialog.item)}>
                {dialog.item.completedAt ? "Reopen" : "Complete"}
              </button>
              {dialog.item.title !== managedTitle && <button className="secondary" disabled={busy}
                onClick={() => open({ ...dialog, action: "edit" })}>Edit task</button>}
              {!dialog.item.completedAt && <button className="secondary" disabled={busy}
                onClick={() => open({ action: "custom", item: dialog.item })}>Postpone</button>}
            </div>
          </div>
        </Dialog>
      )}
      {dialog?.action === "custom" && (
        <Dialog title="Postpone task" close={() => open(null)}>
          <form className="space-y-3" onSubmit={event => {
            event.preventDefault();
            const date = String(new FormData(event.currentTarget).get("date"));
            const time = localSchedule(dialog.item).time;
            const at = time ? toInstant(date, time) : null;
            if (time && !at) return setError("Choose a different date for this local time.");
            void save({ action: "postpone", id: dialog.item.id, version: dialog.item.updatedAt, date, at });
          }}>
            <label>New due date
              <input name="date" type="date" className="field" required defaultValue={localSchedule(dialog.item).date} />
            </label>
            {feedback}
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} className="secondary" onClick={() => move(dialog.item, 1)}>Tomorrow</button>
              <button type="button" disabled={busy} className="secondary" onClick={() => move(dialog.item, 7)}>Next week</button>
              <button className="primary" disabled={busy}>Apply date</button>
            </div>
          </form>
        </Dialog>
      )}
      {dialog?.action === "delete" && (
        <Confirm title="Delete task?" description={dialog.item.title + " will be permanently removed."}
          close={() => open(null)} action="Delete" busy={busy} error={error}
          confirm={() => save({ action: "delete", id: dialog.item.id, version: dialog.item.updatedAt })} />
      )}
    </>
  );
  return { dialogs, busy, open, view, complete, move };
}
