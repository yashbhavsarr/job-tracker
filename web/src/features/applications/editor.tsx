import { useEffect, useState, type FormEvent } from "react";
import { Dialog } from "@/components/dialog";
import { modes, sources, statuses, type Application, type ApplicationFields, type ApplicationSummary } from "@/types/application";
import { loadResumeChoices } from "@/server/resume-actions";
import { ResumeSelector } from "../resumes/selector";
import { initialResume, resumeChange, type ResumeChoice } from "../resumes/model";
import { RecruiterSelector } from "../recruiters/selector";
import { blankApplication } from "./fields";
import { CapturePanel } from "./capture-panel";
import type { CaptureDraft } from "./quick-capture";
import { duplicateMatches } from "./posting-identity";
import { DuplicateNotice } from "./duplicates";

export function Editor({ item, draft, close, today, save, busy, failure, demo, records = [], capture = false, captureDraft }: {
  capture?: boolean;
  captureDraft?: CaptureDraft;
  records?: ApplicationSummary[];
  draft?: ApplicationFields; item?: Application; close: () => void; today: string; busy: boolean; failure?: string; demo: boolean;
  save: (fields: ApplicationFields, recruiterId?: string | null, resumeId?: string | null) => void;
}) {
  const [data, setData] = useState<ApplicationFields>(() => {
    if (draft) return { ...draft, currency: draft.currency ?? "INR" };
    const fields = blankApplication(today);
    if (capture) fields.status = "Saved";
    if (!demo) fields.source = item?.source ?? "";
    if (item) {
      for (const key of Object.keys(fields) as (keyof ApplicationFields)[]) {
        Object.assign(fields, { [key]: item[key] });
      }
    }
    fields.currency = item?.currency ?? "INR";
    return captureDraft ? { ...fields, ...captureDraft, status: "Saved" } : fields;
  });
  const [recruiter, setRecruiter] = useState(item?.contact?.id ?? "");
  const [error, setError] = useState("");
  const [modeConfirmed, setModeConfirmed] = useState(!capture || !!captureDraft?.mode);
  const [reviewed, setReviewed] = useState("");
  const matches = !demo && (!item || item.company !== data.company || item.role !== data.role || item.url !== data.url)
    ? duplicateMatches(data, records, item?.id).map(match => ({
      ...match, blocked: match.blocked && (!item || data.url !== item.url),
    })) : [];
  const reviewKey = JSON.stringify([data.company, data.role, data.url, matches.map(match => match.record.id)]);
  const blocked = matches.some(match => match.blocked);
  const confirmed = reviewed === reviewKey;

  const [choices, setChoices] = useState<ResumeChoice[] | null>();
  const [resume, setResume] = useState(item?.linkedResume?.id ?? "");

  useEffect(() => {
    if (demo) return;
    let active = true;
    loadResumeChoices().then(rows => {
      if (!active) return;
      setChoices(rows);
      setResume(draft ? "" : initialResume(rows ?? [], item));
    }, () => { if (active) setChoices(null); });
    return () => { active = false; };
  }, [demo, item, draft]);

  function change(key: keyof ApplicationFields, value: string) {
    setData(current => ({ ...current, [key]: value }));
    setError("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!demo && choices === undefined) return;
    if (blocked) return setError("This posting is already tracked. Update the existing record instead.");
    if (matches.length && !confirmed) return setError("Review the possible duplicates before saving.");
    if (capture && !modeConfirmed) return setError("Choose the work mode before saving.");
    if (!data.company.trim() || !data.role.trim()) return setError("Enter a company and job role.");
    if (data.url && !/^https?:\/\//i.test(data.url)) return setError("Use an HTTP or HTTPS posting URL.");
    setError("");
    const recruiterId = recruiter === (item?.contact?.id ?? "") ? undefined : recruiter || null;
    const resumeId = resumeChange(resume, item?.linkedResume?.id);
    save({ ...data, company: data.company.trim(), role: data.role.trim(), location: data.location.trim() }, recruiterId, resumeId);
  }

  function input(key: keyof ApplicationFields, label: string, type = "text", required = false) {
    return (
      <label>{label}
        <input className="field" type={type} required={required} maxLength={key === "url" ? 2048 : 120}
          max={key === "date" ? today : undefined}
          value={data[key]} onChange={event => change(key, event.target.value)} />
      </label>
    );
  }

  return (
    <Dialog title={item ? "Edit application" : capture ? "Quick import" : "Add application"} close={close}>
      {!demo && capture && <CapturePanel initialUrl={captureDraft?.url} busy={busy} apply={fields => {
        setData(current => {
          const draft = { ...current };
          for (const key of ["company", "role", "location", "source", "url", "description"] as const) {
            if (!current[key]?.trim() && fields[key]) Object.assign(draft, { [key]: fields[key] });
          }
          if (!modeConfirmed && fields.mode) draft.mode = fields.mode;
          return draft;
        });
        if (fields.mode) setModeConfirmed(true);
        setError("");
      }} />}
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          {input("company", "Company *", "text", true)}
          {input("role", "Job role *", "text", true)}
          {input("location", "Location")}
          <label>Work mode
            <select className="field" required={capture} value={modeConfirmed ? data.mode : ""} onChange={event => {
              if (!event.target.value) { setModeConfirmed(false); return; }
              setModeConfirmed(true);
              change("mode", event.target.value);
            }}>
              {capture && <option value="">Choose work mode</option>}
              {modes.map(mode => <option key={mode}>{mode}</option>)}
            </select>
          </label>
          {!demo && <label>Source
            <select className="field" value={data.source ?? ""} onChange={event => change("source", event.target.value)}>
              <option value="">Unknown</option>
              {sources.map(source => <option key={source}>{source}</option>)}
            </select>
          </label>}
          <label>Status
            <select className="field" value={data.status} onChange={event => change("status", event.target.value)}>
              {statuses.map(status => <option key={status}>{status}</option>)}
            </select>
          </label>
          {input("date", data.status === "Saved" ? "Saved date *" : "Application date *", "date", true)}
          {!demo && <RecruiterSelector company={data.company} value={recruiter} change={id => { setRecruiter(id); setError(""); }} />}
          {!demo && <ResumeSelector choices={choices} selected={resume} change={setResume} />}
          {input("followUp", "Follow-up date", "date")}
          {input("interviewDate", demo ? "Interview date" : "Application interview date", "date")}
          <div className="sm:col-span-2">{input("url", "Posting URL", "url")}</div>
          <DuplicateNotice matches={matches} confirmed={confirmed} confirm={value => setReviewed(value ? reviewKey : "")} />
          {(["description", "notes"] as const).map(key => (
            <label key={key} className="sm:col-span-2">{key === "description" ? "Job description" : "Notes"}
              <textarea className="field" rows={3} maxLength={4000} value={data[key]} onChange={event => change(key, event.target.value)} />
            </label>
          ))}
          <div className="editor-actions sm:col-span-2">
            {(error || failure) && <p role="alert" className="mb-3 font-medium text-ink">{error || failure}</p>}
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" className="secondary" onClick={close}>Cancel</button>
              <button className="primary disabled:opacity-50" disabled={blocked || (matches.length > 0 && !confirmed) || (!demo && choices === undefined)}>{busy ? "Saving…" : "Save application"}</button>
            </div>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
