"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { Dialog } from "@/components/dialog";
import { modes, type ApplicationFields, type ApplicationSummary } from "@/types/application";
import { prepareTrackedApplication } from "@/server/apply-tracking-actions";
import { canonicalPosting, type TrackingRecord } from "../applications/apply-tracking";
import { SubmissionPanel } from "../applications/submission-panel";
import type { Job } from "./model";

export function ApplyFlow({ job, tracked, today, close, refresh }: {
  job: Job; tracked?: ApplicationSummary; today: string; close: () => void; refresh: () => void;
}) {
  const [mode, setMode] = useState<ApplicationFields["mode"] | "">(tracked?.mode ?? job.mode ?? "");
  const [record, setRecord] = useState<TrackingRecord | null>(null);
  const [review, setReview] = useState<ApplicationSummary[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const locked = useRef(false);
  const requestId = useRef("");
  const posting = canonicalPosting(job.url);

  function prepare(event: FormEvent) {
    event.preventDefault();
    if (locked.current || !posting || blocked || (review.length > 0 && !reviewed)) return;
    locked.current = true; requestId.current ||= crypto.randomUUID(); setError("");
    start(async () => {
      try {
        const result = await prepareTrackedApplication({
          company: job.company, role: job.role, location: job.location, mode: mode || undefined,
          url: posting.url, description: job.description, requestId: requestId.current,
          reviewedIds: reviewed ? review.map(row => row.id) : [],
        });
        if (result.record) { setRecord(result.record); refresh(); return; }
        setError(result.error ?? "Could not prepare this application.");
        setReview(result.review ?? []); setReviewed(false); setBlocked(!!result.blocked);
      } catch { setError("Could not confirm the save. Retry this posting with the same request or check Applications."); }
      finally { locked.current = false; }
    });
  }

  return <Dialog title="Apply & track" close={() => { if (!locked.current && !confirming) close(); }}>
    <div className="space-y-4">
      <div><p className="text-sm text-muted wrap-anywhere">{job.company}</p>
        <h3 className="text-lg font-semibold wrap-anywhere">{job.role}</h3>
        {job.location && <p className="text-sm text-muted wrap-anywhere">{job.location}</p>}
      </div>
      {record ? <>
        <SubmissionPanel key={record.id + ":" + record.updatedAt} record={record} today={today} employerUrl={posting?.url}
          onBusyChange={setConfirming} onUpdate={next => { setRecord(next); refresh(); }} />
        <div className="flex flex-wrap justify-between gap-2">
          <Link className="secondary" href={"/dashboard/applications?application=" + record.id}>View tracked application</Link>
          <button type="button" className="secondary" disabled={confirming} onClick={close}>Done for now</button>
        </div>
      </> : <form className="space-y-4 text-sm" onSubmit={prepare}>
        <p className="text-muted">JobTrack will reuse an exact matching record or save the posting with its details. You don’t need to retype the company, role or description.</p>
        <label className="block">Work mode<select className="field" value={mode} required={!tracked} disabled={busy || !!tracked}
          onChange={e => setMode(e.target.value as ApplicationFields["mode"] | "")}>
          <option value="">Choose work mode</option>{modes.map(value => <option key={value}>{value}</option>)}
        </select></label>
        {review.length > 0 && <section aria-label="Potential duplicate applications" className="rounded-xl border border-line bg-paper p-3">
          <p className="font-semibold">{blocked ? "Review existing applications" : "Possible duplicate applications"}</p>
          <ul className="divide-y divide-line">{review.map(row => <li key={row.id} className="py-2">
            <a className="text-brand underline wrap-anywhere" href={"/dashboard/applications?application=" + row.id} target="_blank" rel="noopener noreferrer">{row.company} · {row.role}</a>
            <p className="text-muted">{row.status} · {row.date}</p>
          </li>)}</ul>
          {!blocked && <label className="flex items-center gap-2"><input type="checkbox" checked={reviewed} disabled={busy}
            onChange={e => setReviewed(e.target.checked)} /> This is a separate application.</label>}
        </section>}
        {error && <p role="alert">{error}</p>}
        {!posting && <p role="alert">Unsupported posting link. Use the existing capture editor instead.</p>}
        <div className="flex flex-wrap justify-end gap-2"><button className="secondary" type="button" disabled={busy} onClick={close}>Cancel</button>
          <button className="primary" type="submit" disabled={busy || !posting || blocked || (!mode && !tracked) || (review.length > 0 && !reviewed)}>
            {busy ? "Preparing…" : tracked ? "Continue to application" : "Save & continue"}
          </button></div>
      </form>}
    </div>
  </Dialog>;
}
