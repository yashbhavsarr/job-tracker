"use client";

import { useRecordLink } from "@/hooks/use-record-link";
import { useRef, useState } from "react";
import Link from "next/link";
import { Confirm, Dialog } from "@/components/dialog";
import { PageHeader, Panel } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { loadRecruiterNotes, mutateRecruiter } from "@/server/recruiter-actions";
import { RecruiterEditor } from "./editor";
import { directory, type Recruiter } from "./model";
import { email, linkedin, phone, type RecruiterChange } from "./validation";

type Modal =
  | { action: "create" }
  | { action: "view" | "edit"; item: Recruiter; notes: string }
  | { action: "delete"; item: Recruiter };

function ContactLinks({ item }: { item: Recruiter }) {
  const profile = linkedin.safeParse(item.linkedin);
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm wrap-anywhere">
      {item.email && (email.safeParse(item.email).success
        ? <a className="text-brand underline" href={"mailto:" + encodeURIComponent(item.email)}>{item.email}</a>
        : <span>{item.email}</span>)}
      {item.phone && (phone.safeParse(item.phone).success
        ? <a className="text-brand underline" href={"tel:" + item.phone.replace(/[^+\d]/g, "")}>{item.phone}</a>
        : <span>{item.phone}</span>)}
      {profile.success && profile.data && (
        <a className="text-brand underline" href={profile.data} target="_blank" rel="noopener noreferrer">LinkedIn</a>
      )}
    </div>
  );
}

export function RecruiterDirectory({ records: serverRecords, companies }: { records: Recruiter[]; companies: string[] }) {
  const [query, setQuery] = useState("");
  const [company, setCompany] = useState("");
  const [recent, setRecent] = useState(false);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Modal | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [saved, setSaved] = useState<{ before: string; item: Recruiter } | null>(null);
  // A fast reopen can precede the refreshed server props. Use the committed version only
  // while the directory still contains the exact row that was edited.
  const records = saved ? serverRecords.map(row => row.id === saved.item.id && row.updatedAt === saved.before
    ? saved.item : row) : serverRecords;
  const { items, count, pages, current } = directory(records, query, company, recent, page);

  useRecordLink("recruiter", records, item => open(item, "view"), true);
  useRecordLink("add", [{ id: "1" }], () => setDialog({ action: "create" }), true);

  function close() {
    if (locked.current) return;
    setDialog(null);
    setError("");
  }

  async function open(item: Recruiter, action: "view" | "edit" | "delete") {
    if (locked.current) return;
    setError("");
    setSuccess("");
    if (action === "delete") {
      setDialog({ action, item });
      return;
    }
    locked.current = true;
    setBusy(true);
    try {
      const notes = await loadRecruiterNotes(item.id, item.updatedAt);
      if (notes === null) throw new Error("Contact unavailable");
      setDialog({ action, item, notes });
    } catch {
      setError("Could not load this contact. Try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function save(change: RecruiterChange) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await mutateRecruiter(change);
      if (result.error) setError(result.error);
      else {
        if (change.action === "edit" && result.updatedAt && dialog?.action === "edit") {
          const { name, email, designation, phone, linkedin } = change.fields;
          setSaved({ before: change.version, item: {
            ...dialog.item, name, email, designation, phone, linkedin, updatedAt: result.updatedAt,
          } });
        }
        setDialog(null);
        setSuccess(change.action === "delete" ? "Recruiter deleted." : "Recruiter saved.");
        if (change.action === "create") setPage(1);
      }
    } catch {
      setError("Could not confirm the change. Check the directory before retrying.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <PageHeader title="Recruiters" description="Keep contacts and their linked applications together." />
        <button className="primary mb-4" disabled={busy}
          onClick={() => { setError(""); setSuccess(""); setDialog({ action: "create" }); }}>Add recruiter</button>
      </div>
      {!dialog && error && <Feedback state="error">{error}</Feedback>}
      {success && <Feedback state="success">{success}</Feedback>}
      {!dialog && busy && <Feedback state="loading">Loading recruiter…</Feedback>}
      <Panel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input className="field" type="search" aria-label="Search by name, company or email" placeholder="Name, company or email"
            value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} />
          <select className="field" aria-label="Company" value={company}
            onChange={event => { setCompany(event.target.value); setPage(1); }}>
            <option value="">All companies</option>
            {companies.map(name => <option key={name}>{name}</option>)}
          </select>
          <select className="field" aria-label="Sort recruiters" value={recent ? "recent" : "name"}
            onChange={event => { setRecent(event.target.value === "recent"); setPage(1); }}>
            <option value="name">Name A–Z</option>
            <option value="recent">Recently added</option>
          </select>
        </div>
        <p role="status" className="my-4 text-sm text-muted">{count} of {records.length} recruiters</p>
        {!count && <p className="py-10 text-center text-muted">
          {records.length ? "No matching recruiters. Try another search or company." : "Add your first recruiter to start linking applications."}
        </p>}
        <div className="grid divide-y divide-line">
          {items.map(item => (
            <article key={item.id} className="grid min-w-0 grid-cols-1 gap-3 items-center px-2 py-3 text-sm wrap-anywhere sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <button className="text-left font-semibold text-brand hover:underline" disabled={busy}
                  onClick={() => open(item, "view")}>{item.name}</button>
                <p className="text-muted">{item.designation}</p>
                <p>{item.company}</p>
              </div>
              <ContactLinks item={item} />
              <p className="w-fit rounded-lg bg-paper px-2 py-1 text-xs font-medium">{item.applications.length} linked applications</p>
              <div className="flex flex-wrap items-center gap-4 text-brand">
                {(["view", "edit", "delete"] as const).map(action => (
                  <button key={action} className="min-h-11 capitalize underline" disabled={busy}
                    aria-label={action + " " + item.name} onClick={() => open(item, action)}>{action}</button>
                ))}
              </div>
            </article>
          ))}
        </div>
        {pages > 1 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <button className="secondary" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
            <span>Page {current} of {pages}</span>
            <button className="secondary" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
          </div>
        )}
      </Panel>
      {dialog?.action === "view" && (
        <Dialog title={dialog.item.name} close={close}>
          <div className="space-y-3 text-sm wrap-anywhere">
            <p>{[dialog.item.designation, dialog.item.company].filter(Boolean).join(" · ")}</p>
            <ContactLinks item={dialog.item} />
            <h3 className="font-semibold">Personal notes</h3>
            <p className="whitespace-pre-wrap">{dialog.notes || "No notes."}</p>
            <h3 className="font-semibold">Linked applications</h3>
            {!dialog.item.applications.length && <p className="text-muted">No linked applications.</p>}
            <ul className="divide-y divide-line">
              {dialog.item.applications.map(app => (
                <li key={app.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <Link href={"/dashboard/applications?application=" + app.id} className="text-brand underline">{app.role}</Link>
                  <span>{app.status}</span>
                </li>
              ))}
            </ul>
            <button className="primary" onClick={() => setDialog({ ...dialog, action: "edit" })}>Edit recruiter</button>
          </div>
        </Dialog>
      )}
      {(dialog?.action === "create" || dialog?.action === "edit") && (
        <RecruiterEditor records={records} companies={companies} item={dialog.action === "edit" ? dialog.item : undefined}
          notes={dialog.action === "edit" ? dialog.notes : ""} save={save} close={close} busy={busy} error={error} />
      )}
      {dialog?.action === "delete" && (
        <Confirm title="Delete recruiter?" description={dialog.item.name + " will be removed. " +
          dialog.item.applications.length + " linked applications will lose this contact. Applications and companies will be kept."}
          close={close} busy={busy} error={error} action="Delete"
          confirm={() => save({ action: "delete", id: dialog.item.id, version: dialog.item.updatedAt })} />
      )}
    </>
  );
}
