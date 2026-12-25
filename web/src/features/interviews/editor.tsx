"use client";

import { useRef, useState, type FormEvent } from "react";
import { Dialog } from "@/components/dialog";
import { Feedback } from "@/features/auth/feedback";
import { mutateInterview } from "@/server/interview-actions";
import { applicationRound, localSchedule, outcomes, toInstant, type InterviewDetail, type Outcome, type Position } from "./model";
import { interviewChange, type InterviewChange } from "./validation";

type Booking = Extract<InterviewChange, { action: "schedule" | "edit" }>;

export function InterviewEditor({ positions, item, close, saved, initialDate }: {
  positions: Position[];
  item?: InterviewDetail;
  initialDate?: string;
  close: () => void;
  saved: () => void;
}) {
  const initial = item ? localSchedule(item) : { date: initialDate ?? "", time: "" };
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const position = item ? positions.find(row => row.id === item.applicationId) : positions[0];
  if (!position) return <Dialog title="Interview" close={close}><Feedback state="error">Application unavailable.</Feedback></Dialog>;
  const legacy = item?.round === applicationRound;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const input = new FormData(event.currentTarget);
    const at = time ? (item && date === initial.date && time === initial.time ? item.at : toInstant(date, time)) : null;
    if (time && !at) return setError("This local time does not exist. Choose another time.");
    const fields = {
      round: String(input.get("round")), date: time ? null : date, at,
      location: String(input.get("location")), url: String(input.get("url")), notes: String(input.get("notes")),
    };
    const outcome = input.get("outcome") as Outcome;
    const change: Booking = item
      ? { action: "edit", id: item.id, version: item.updatedAt, fields, outcome: outcome === item.outcome ? undefined : outcome }
      : { action: "schedule", applicationId: String(input.get("application")), fields };
    if (!interviewChange.safeParse(change).success) {
      return setError("Enter a round name, a valid date and an HTTP or HTTPS meeting link if needed.");
    }
    await save(change);
  }

  async function save(change: Booking) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await mutateInterview(change);
      if (result.conflict) setConflict(change);
      else if (result.error) {
        setConflict(null);
        setError(result.error);
      } else saved();
    } catch {
      setConflict(null);
      setError("Could not confirm the change. Check your interviews before retrying.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog title={item?.outcome === "scheduled" ? "Edit or reschedule interview" : item ? "Edit interview" : "Schedule interview"} close={() => { if (!locked.current) close(); }}>
      <form onSubmit={submit}>
        <fieldset disabled={busy || !!conflict} className="grid min-w-0 grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          {item || positions.length === 1 ? (
            <div className="sm:col-span-2 wrap-anywhere">
              <p className="font-medium">{position.company} · {position.role}</p>
              <input type="hidden" name="application" value={position.id} />
            </div>
          ) : (
            <label className="sm:col-span-2">Application
              <select name="application" className="field" required defaultValue="">
                <option value="" disabled>Choose an application</option>
                {positions.map(row => <option key={row.id} value={row.id}>{row.company} · {row.role}</option>)}
              </select>
            </label>
          )}
          <label className="sm:col-span-2">Interview round
            <input name="round" className="field" maxLength={120} required placeholder="Technical interview"
              defaultValue={legacy ? "Application interview" : item?.round} />
            {legacy && <span className="text-xs text-muted">Saving moves this round out of the application editor.</span>}
          </label>
          <label>Date
            <input className="field" type="date" required value={date} onChange={event => setDate(event.target.value)} />
          </label>
          <label>Time (optional)
            <input className="field" type="time" value={time} onChange={event => setTime(event.target.value)} />
          </label>
          <p className="text-xs text-muted sm:col-span-2">
            Times use {Intl.DateTimeFormat().resolvedOptions().timeZone}. Leave time blank for a date-only interview.
          </p>
          {item && <label>Outcome
            <select name="outcome" className="field" defaultValue={item.outcome}>
              {outcomes.filter(value => value !== "cancelled" || item.outcome === value)
                .map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>}
          <label>Location
            <input name="location" className="field" maxLength={250} defaultValue={item?.location} />
          </label>
          <label className="sm:col-span-2">Meeting link
            <input name="url" className="field" type="url" maxLength={2048} defaultValue={item?.url} />
          </label>
          <label className="sm:col-span-2">Notes
            <textarea name="notes" className="field" rows={3} maxLength={4000} defaultValue={item?.notes} />
          </label>
          {!conflict && <div className="sm:col-span-2">
            {error && <Feedback state="error">{error}</Feedback>}
            <div className="mt-3 flex flex-wrap justify-end gap-3">
              <button type="button" className="secondary" onClick={close}>Cancel</button>
              <button className="primary">{busy ? "Saving…" : item ? "Save changes" : "Schedule interview"}</button>
            </div>
          </div>}
        </fieldset>
        {conflict && (
          <div className="mt-4">
            <Feedback state="info">Another interview starts at this time. Save both interviews?</Feedback>
            <div className="mt-3 flex flex-wrap justify-end gap-3 text-sm">
              <button type="button" className="secondary" disabled={busy} onClick={() => setConflict(null)}>Review time</button>
              <button type="button" className="primary" disabled={busy}
                onClick={() => save({ ...conflict, confirmConflict: true })}>
                {busy ? "Saving…" : "Save anyway"}
              </button>
            </div>
          </div>
        )}
      </form>
    </Dialog>
  );
}
