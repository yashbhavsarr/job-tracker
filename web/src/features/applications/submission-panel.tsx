"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { ExternalLink, CheckCircle2 } from "lucide-react";
import { confirmApplicationSubmission } from "@/server/apply-tracking-actions";
import { safeApplicationUrl, type TrackingRecord } from "./apply-tracking";

export function SubmissionPanel({ record, today, employerUrl, onUpdate, onBusyChange }: {
  record: TrackingRecord; today: string; employerUrl?: string;
  onUpdate: (record: TrackingRecord) => void; onBusyChange?: (busy: boolean) => void;
}) {
  const [date, setDate] = useState(record.submittedOn ?? today);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const locked = useRef(false);
  const url = safeApplicationUrl(employerUrl ?? record.url);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (locked.current || !confirmed || !date) return;
    locked.current = true; setError(""); onBusyChange?.(true);
    start(async () => {
      try {
        const result = await confirmApplicationSubmission({ id: record.id, version: record.updatedAt, date, confirmed: true });
        if (!result.record || result.error) { setError(result.error ?? "Could not confirm submission."); return; }
        onUpdate(result.record);
      } catch { setError("Could not confirm the change. Reopen this record before retrying."); }
      finally { locked.current = false; onBusyChange?.(false); }
    });
  }

  return <section aria-label="Track application submission" className="rounded-xl border border-line bg-paper p-4 space-y-3 text-sm">
    <div className="flex flex-wrap items-center gap-2">
      <CheckCircle2 size={18} className="text-brand" aria-hidden />
      <h3 className="font-semibold">Tracked · {record.status}</h3>
    </div>
    {url && <a className="secondary inline-flex items-center gap-2" href={url} target="_blank" rel="noopener noreferrer">
      Open employer application <ExternalLink size={14} aria-hidden />
    </a>}
    {record.status === "Saved" ? <>
      <p className="text-muted">Complete the application on the employer’s site. Opening it does not mark it as Applied. Return here after submitting, or leave it Saved for later.</p>
      <form onSubmit={submit} className="space-y-3">
        <label className="block">Submission date<input type="date" className="field" required max={today}
          value={date} disabled={busy || !!record.submittedOn} onChange={e => setDate(e.target.value)} /></label>
        {record.submittedOn && <p className="text-xs text-muted">Your previously recorded submission date will be preserved.</p>}
        <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} disabled={busy}
          onChange={e => setConfirmed(e.target.checked)} /> I confirm I submitted this application to the employer.</label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy || !confirmed || !date}>{busy ? "Confirming…" : "Confirm submission"}</button>
      </form>
    </> : <p role="status" className="text-muted">{record.status === "Applied" ? "Submission recorded." : "This application is already tracked at a later or different stage. Its status was not changed."}{record.submittedOn && " Original submission: " + record.submittedOn + "."}</p>}
  </section>;
}
