"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Templates } from "./templates";
import { blankApplication } from "./fields";
import { Confirm, Dialog as Modal } from "@/components/dialog";
import { Feedback } from "@/features/auth/feedback";
import type { Application, ApplicationFields, ApplicationSummary, Status } from "@/types/application";
import type { ApplicationChange, MutationResult } from "./validation";
import { ApplicationList } from "./list";
import { Pipeline } from "./pipeline";
import { Editor } from "./editor";
import { Details } from "./details";
import { InterviewEditor } from "../interviews/editor";

type Dialog =
  | { action: "templates" }
  | { action: "add"; draft?: ApplicationFields; capture?: boolean }
  | { action: "edit" | "detail" | "schedule"; item: Application }
  | { action: "delete"; item: ApplicationSummary };
type Move = Extract<ApplicationChange, { action: "move" }>;

export function ApplicationManager({ records, today, load, mutate, demo = false, add = false, capture = false, pipeline = false, initial, company }: {
  records: ApplicationSummary[];
  today: string;
  load: (id: string, includeHistory: boolean) => Promise<Application | null> | Application | null;
  mutate: (input: ApplicationChange) => Promise<MutationResult> | MutationResult;
  demo?: boolean;
  add?: boolean;
  capture?: boolean;
  pipeline?: boolean;
  initial?: Application;
  company?: string;
}) {
  const router = useRouter();
  const locked = useRef(false);
  const [loading, setLoading] = useState(false);
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const requestId = useRef<string | undefined>(undefined);
  const [dialog, setDialog] = useState<Dialog | null>(initial ? { action: "detail", item: initial } : capture && !demo ? { action: "add", capture: true } : add ? { action: "add" } : null);
  const [visible, moveCard] = useOptimistic(records, (current, change: Move) =>
    current.map(item => item.id === change.id ? { ...item, status: change.status } : item)
  );
  const busy = loading || saving;

  useEffect(() => {
    if (!success) return;
    const timeout = window.setTimeout(() => setSuccess(""), 4000);
    return () => window.clearTimeout(timeout);
  }, [success]);

  function close() {
    if (locked.current) return;
    setDialog(null);
    setError("");
    requestId.current = undefined;
    if (add || initial || capture) router.replace("/dashboard/applications", { scroll: false });
  }

  async function open(item: ApplicationSummary, action: "edit" | "detail" | "delete") {
    if (locked.current) return;
    setError("");
    setSuccess("");
    if (action === "delete") {
      setDialog({ action, item });
      return;
    }
    locked.current = true;
    setLoading(true);
    try {
      const record = await load(item.id, action === "detail");
      if (!record) throw new Error("Application unavailable");
      setDialog({ action, item: record });
    } catch {
      setError("Could not load this application. Try again.");
    } finally {
      locked.current = false;
      setLoading(false);
    }
  }

  function submit(input: ApplicationChange) {
    if (locked.current) return;
    locked.current = true;
    setError("");
    setSuccess("");
    startSaving(async () => {
      if (input.action === "move" && !demo) moveCard(input);
      try {
        const result = await mutate(input);
        if (result.error) {
          setError(result.error);
          return;
        }
        locked.current = false;
        close();
        if (!demo) setSuccess(input.action === "delete" ? "Application deleted." : "Application saved.");
      } catch {
        setError("Could not confirm the change. Check your applications before retrying.");
      } finally {
        locked.current = false;
      }
    });
  }

  function save(fields: ApplicationFields, recruiterId?: string | null, resumeId?: string | null) {
    if (dialog?.action === "edit") {
      submit({ action: "save", fields, recruiterId, resumeId, id: dialog.item.id, version: dialog.item.updatedAt });
    } else {
      if (!demo) requestId.current ??= crypto.randomUUID();
      submit({ action: "save", fields, recruiterId, resumeId, requestId: requestId.current });
    }
  }

  function move(item: ApplicationSummary, status: Status) {
    if (item.status !== status) submit({ action: "move", id: item.id, version: item.updatedAt, status });
  }

  return (
    <>
      {!dialog && error && <Feedback state="error">{error}</Feedback>}
      {success && (
        <div className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-4 z-20 mx-auto max-w-sm rounded-xl border border-line shadow-lg">
          <Feedback state="success">{success}</Feedback>
        </div>
      )}
      {!dialog && busy && <Feedback state="loading">{loading ? "Loading application…" : "Saving…"}</Feedback>}
      {pipeline ? (
        <Pipeline records={visible} move={move} open={open} busy={busy} />
      ) : (
        <ApplicationList company={company} records={visible} move={move} open={open} busy={busy} demo={demo}
          add={() => { setError(""); setSuccess(""); setDialog({ action: "add" }); }}
          templates={() => { setError(""); setSuccess(""); setDialog({ action: "templates" }); }}
          quickCapture={() => { setError(""); setSuccess(""); setDialog({ action: "add", capture: true }); }} />
      )}
      {dialog?.action === "templates" && <Modal title="Templates" close={close}>
        <Templates apply={fields => setDialog({ action: "add", draft: { ...blankApplication(today), ...fields } })} />
      </Modal>}
      {(dialog?.action === "add" || dialog?.action === "edit") && (
        <Editor records={records} capture={dialog.action === "add" && !!dialog.capture} draft={dialog.action === "add" ? dialog.draft : undefined} item={dialog.action === "edit" ? dialog.item : undefined} close={close} today={today} busy={busy}
          demo={demo} failure={error} save={save} />
      )}
      {dialog?.action === "detail" && <Details item={dialog.item} close={close} demo={demo} today={today}
        duplicate={() => {
          const { company, role, location, mode, source, description, url } = dialog.item;
          setDialog({ action: "add", draft: {
            company, role, location, mode, source, description, url,
            status: "Saved", date: today, notes: "", followUp: "", interviewDate: "", salaryMin: "", salaryMax: "",
          } });
        }}
        refresh={() => void open(dialog.item, "detail")}
        schedule={() => setDialog({ action: "schedule", item: dialog.item })}
        edit={() => setDialog({ action: "edit", item: dialog.item })} remove={() => setDialog({ action: "delete", item: dialog.item })} />}
      {dialog?.action === "schedule" && (
        <InterviewEditor positions={[dialog.item]} close={() => setDialog({ action: "detail", item: dialog.item })}
          saved={() => {
            setDialog(null);
            void open(dialog.item, "detail");
            setSuccess("Interview scheduled.");
          }} />
      )}
      {dialog?.action === "delete" && (
        <Confirm title="Delete application?" description={dialog.item.role + " at " + dialog.item.company +
          (demo ? " will be removed from the demo." : " and its related records will be permanently deleted.")}
          action="Delete" close={close} busy={busy} error={error}
          confirm={() => submit({ action: "delete", id: dialog.item.id, version: dialog.item.updatedAt })} />
      )}
    </>
  );
}
