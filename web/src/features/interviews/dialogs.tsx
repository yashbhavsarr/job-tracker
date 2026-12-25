"use client";

import { useEffect, useRef, useState } from "react";
import { Confirm, Dialog } from "@/components/dialog";
import { Feedback } from "@/features/auth/feedback";
import { loadInterview, mutateInterview } from "@/server/interview-actions";
import { InterviewEditor } from "./editor";
import { formatOf, scheduleLabel, type Interview, type InterviewDetail, type Position } from "./model";

type Modal =
  | { action: "schedule"; date?: string }
  | { action: "view" | "edit"; item: InterviewDetail }
  | { action: "cancel" | "delete"; item: Interview };

export function useInterviewDialogs(positions: Position[], initialDate?: string) {
  const [dialog, setDialog] = useState<Modal | null>(initialDate && positions.length ? { action: "schedule", date: initialDate } : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const locked = useRef(false);
  const byId = new Map(positions.map(row => [row.id, row]));

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(""), 4000);
    return () => window.clearTimeout(timer);
  }, [success]);

  function close() {
    if (locked.current) return;
    setDialog(null);
    setError("");
  }

  function saved(message: string) {
    close();
    setSuccess(message);
  }

  async function open(item: Interview, action: "view" | "edit" | "cancel" | "delete") {
    if (locked.current) return;
    setError("");
    setSuccess("");
    if (action === "cancel" || action === "delete") {
      setDialog({ action, item });
      return;
    }
    locked.current = true;
    setBusy(true);
    try {
      const detail = await loadInterview(item.id);
      if (!detail) throw new Error("Unavailable");
      setDialog({ action, item: detail });
    } catch {
      setError("Could not load this interview. Try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function confirm(action: "cancel" | "delete", item: Interview) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await mutateInterview({ action, id: item.id, version: item.updatedAt });
      if (result.error) setError(result.error);
      else {
        locked.current = false;
        saved(action === "cancel" ? "Interview cancelled." : "Interview deleted.");
      }
    } catch {
      setError("Could not confirm the change. Check your interviews before retrying.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function schedule(date?: string) {
    setError("");
    setSuccess("");
    setDialog({ action: "schedule", date });
  }

  const dialogs = (
    <>
      {!dialog && error && <Feedback state="error">{error}</Feedback>}
      {!dialog && busy && <Feedback state="loading">Loading interview…</Feedback>}
      {success && <Feedback state="success">{success}</Feedback>}
      {(dialog?.action === "schedule" || dialog?.action === "edit") && (
        <InterviewEditor positions={positions} initialDate={dialog.action === "schedule" ? dialog.date : undefined}
          item={dialog.action === "edit" ? dialog.item : undefined}
          close={close} saved={() => saved(dialog.action === "edit" ? "Interview updated." : "Interview scheduled.")} />
      )}
      {dialog?.action === "view" && (
        <Dialog title={dialog.item.round} close={close}>
          <div className="space-y-3 text-sm wrap-anywhere">
            <p className="font-semibold">{byId.get(dialog.item.applicationId)?.company} · {byId.get(dialog.item.applicationId)?.role}</p>
            <p>{scheduleLabel(dialog.item)} · {dialog.item.outcome}</p>
            <p>{formatOf(dialog.item)}{dialog.item.location && " · " + dialog.item.location}</p>
            {dialog.item.url && <a className="block text-brand underline" href={dialog.item.url} target="_blank" rel="noopener noreferrer">Open meeting link</a>}
            <p className="whitespace-pre-wrap">{dialog.item.notes || "No notes."}</p>
            <div className="flex flex-wrap gap-3">
              <button className="primary" onClick={() => setDialog({ action: "edit", item: dialog.item })}>
                {dialog.item.outcome === "scheduled" ? "Edit / reschedule" : "Edit interview"}
              </button>
              {dialog.item.outcome === "scheduled" && (
                <button className="secondary" onClick={() => open(dialog.item, "cancel")}>Cancel interview</button>
              )}
            </div>
          </div>
        </Dialog>
      )}
      {(dialog?.action === "cancel" || dialog?.action === "delete") && (
        <Confirm title={dialog.action === "cancel" ? "Cancel interview?" : "Delete interview?"}
          description={dialog.item.round + " · " + scheduleLabel(dialog.item) +
            (dialog.action === "cancel" ? " will remain in your cancelled interviews." : " will be permanently deleted.")}
          close={close} error={error} busy={busy} action={dialog.action === "cancel" ? "Cancel interview" : "Delete"}
          busyLabel={dialog.action === "cancel" ? "Cancelling…" : "Deleting…"}
          confirm={() => confirm(dialog.action, dialog.item)} />
      )}
    </>
  );
  return { open, schedule, busy, dialogs };
}
