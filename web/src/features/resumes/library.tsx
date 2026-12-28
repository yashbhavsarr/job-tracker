"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import Link from "next/link";
import { Confirm, Dialog } from "@/components/dialog";
import { PageHeader, Panel } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { createClient } from "@/lib/supabase/client";
import { deleteResume, finishUpload, prepareUpload, renameResume, setDefaultResume } from "@/server/resume-actions";
import { bucket, formatSize, maxBytes, resumeName, validPdf, type Resume } from "./model";

type Modal = { action: "upload"; name: string } | { action: "delete" | "rename"; item: Resume };

async function upload(file: File, name: string) {
  if ((file.type && file.type !== "application/pdf") || !/\.pdf$/i.test(file.name) ||
    file.size > maxBytes || !validPdf(new Uint8Array(await file.arrayBuffer()))) {
    return { error: "Choose a valid PDF up to 5 MB." };
  }
  const prepared = await prepareUpload(name, file.size);
  if ("error" in prepared) return { error: prepared.error };
  let failed = false;
  try {
    const result = await createClient().storage.from(bucket).upload(
      prepared.path, file.slice(0, file.size, "application/pdf"), { upsert: false, contentType: "application/pdf" },
    );
    failed = !!result.error;
  } catch {
    failed = true;
  }
  return finishUpload(prepared.path, name, failed);
}

function VersionAnalytics({ item }: { item: Resume }) {
  const metrics = item.metrics;
  const percent = (value: number | null) => value === null ? "—" : value + "%";
  return (
    <details className="mt-2 text-sm">
      <summary className="py-2 font-medium text-brand underline">Applications and analytics</summary>
      <p className="my-2 text-muted">Based on current résumé links. Only submitted applications count toward metrics.</p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          ["Submitted", metrics.submitted], ["Responses", metrics.responded],
          ["Interviews", metrics.interviewed], ["Offers", metrics.offers],
          ["Response rate", percent(metrics.responseRate)], ["Interview conversion", percent(metrics.conversionRate)],
        ].map(([label, value]) => (
          <div key={label}><dt className="text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>
        ))}
      </dl>
      <p className="my-3 text-xs text-muted">
        Responses include Screening, Interview, Offer or Rejected. Conversion counts interviews followed by an offer.
        Each application counts once per stage. A dash indicates no submissions or interviews for that rate.
      </p>
      {item.applications.map(app => (
        <div key={app.id} className="flex flex-wrap justify-between gap-2 border-t border-line py-2">
          <Link href={"/dashboard/applications?application=" + app.id} className="text-brand underline">
            {app.role} · {app.company}
          </Link>
          <span>{app.status}</span>
        </div>
      ))}
    </details>
  );
}

export function Library({ records, used }: { records: Resume[]; used: number | null }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const [dialog, setDialog] = useState<Modal | null>(null);
  const [file, setFile] = useState<File>();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const selected = useSearchParams().get("resume");
  const visible = records.filter(item => (!selected || selected === item.id) && item.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) || b.version - a.version
      : sort === "size" ? (b.bytes ?? 0) - (a.bytes ?? 0) : b.uploadedAt.localeCompare(a.uploadedAt));

  function open(next: Modal | null, selected?: File) {
    if (locked.current) return;
    setDialog(next);
    setFile(selected);
    setError("");
    setSuccess("");
  }

  async function toggleDefault(item: Resume) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setSuccess("");
    setError("");
    try {
      const result = await setDefaultResume(item.id, !item.isDefault);
      if (result.error) setError(result.error);
      else setSuccess(item.isDefault ? "Default removed." : "Default set for new applications.");
    } catch {
      setError("Could not confirm the default. Check the library and try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function submit(name: string) {
    if (locked.current || !dialog) return;
    if (dialog.action !== "delete" && !resumeName.safeParse(name).success) return setError("Enter a résumé name.");
    if (dialog.action === "upload" && !file) return setError("Choose a PDF first.");
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const result = dialog.action === "delete" ? await deleteResume(dialog.item.id, dialog.item.updatedAt)
        : dialog.action === "rename" ? await renameResume(dialog.item.id, dialog.item.updatedAt, name)
        : await upload(file!, name);
      if (result.error) setError(result.error);
      else {
        setDialog(null);
        setFile(undefined);
        setSuccess(dialog.action === "delete" ? "Résumé deleted." : dialog.action === "rename" ? "Résumé renamed." : "Résumé uploaded.");
      }
    } catch {
      setError("Could not confirm the change. Check the library before retrying.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <PageHeader title="Résumés" description="Manage your private PDF versions." />
        <button className="primary mb-4" onClick={() => open({ action: "upload", name: "" })}>Upload résumé</button>
      </div>
      {!dialog && error && <Feedback state="error">{error}</Feedback>}
      {!dialog && busy && <Feedback state="loading">Updating default…</Feedback>}
      {success && <Feedback state="success">{success}</Feedback>}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p>{records.length} files · {used === null ? "Storage total unavailable" : formatSize(used) + " used"}</p>
          <p className="text-muted">PDF only · 5 MB per file</p>
        </div>
        <div className="my-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input type="search" className="field" aria-label="Search résumés" placeholder="Search by name"
            value={query} onChange={event => setQuery(event.target.value)} />
          <select className="field" aria-label="Sort résumés" value={sort} onChange={event => setSort(event.target.value)}>
            <option value="recent">Newest first</option><option value="name">Name A–Z</option><option value="size">Largest first</option>
          </select>
        </div>
        {selected && <Link href="/dashboard/resumes" className="text-brand underline">Show all résumés</Link>}
        {!visible.length && <p className="py-8 text-center text-muted">
          {records.length ? "No matching résumés." : "Upload your first résumé to start a version history."}
        </p>}
        <div className="grid gap-3 lg:grid-cols-2">
          {visible.map(item => {
            const url = "/dashboard/resumes/file?id=" + item.id;
            return (
              <article key={item.id} className="min-w-0 rounded-xl border border-line p-3 shadow-xs text-sm wrap-anywhere">
                <h2 className="border-b border-line pb-2 text-base font-semibold">{item.name} · v{item.version}{item.isDefault && <span className="ml-2 rounded-full bg-brand px-2 py-1 text-xs text-panel">Default</span>}</h2>
                <p className="mt-1 text-muted">{item.bytes === null ? "Size unknown" : formatSize(item.bytes)} · {item.uploadedAt.slice(0, 10)}</p>
                <p className="text-muted">{item.applications.length} linked applications</p>
                {item.deleting && <p role="status">Deletion incomplete. Retry to finish removing this file.</p>}
                <div className="mt-3 flex flex-wrap gap-x-4 text-brand">
                  {!item.deleting && <>
                    <a className="py-3 underline" href={url} target="_blank" rel="noopener noreferrer">Preview</a>
                    <a className="py-3 underline" href={url + "&download=1"}>Download</a>
                    <button className="py-3 underline" disabled={busy} onClick={() => toggleDefault(item)}>
                      {item.isDefault ? "Unset default" : "Set as default"}
                    </button>
                    <button className="py-3 underline" onClick={() => open({ action: "rename", item })}>Rename</button>
                    <button className="py-3 underline" onClick={() => open({ action: "upload", name: item.name })}>New version</button>
                  </>}
                  <button disabled={item.applications.length > 0} className="py-3 underline disabled:opacity-50"
                    onClick={() => open({ action: "delete", item })}>{item.deleting ? "Retry deletion" : "Delete"}</button>
                </div>
                {!item.deleting && <VersionAnalytics item={item} />}
                {item.applications.length > 0 && <p className="text-xs text-muted">Linked résumés cannot be deleted.</p>}
              </article>
            );
          })}
        </div>
      </Panel>
      {dialog?.action === "delete" && <Confirm title="Delete résumé?" close={() => open(null)} action="Delete"
        description={dialog.item.name + " v" + dialog.item.version + " will be permanently removed."}
        busy={busy} error={error} confirm={() => submit("")} />}
      {(dialog?.action === "rename" || dialog?.action === "upload") && (
        <Dialog title={dialog.action === "upload" ? "Upload résumé" : "Rename résumé"} close={() => open(null)}>
          <form onSubmit={event => {
            event.preventDefault();
            void submit(String(new FormData(event.currentTarget).get("name")));
          }}>
            <fieldset className="space-y-4 text-sm" disabled={busy}>
              <label className="block">Name
                <input className="field" name="name" required maxLength={120}
                  readOnly={dialog.action === "upload" && !!dialog.name}
                  defaultValue={dialog.action === "upload" ? dialog.name : dialog.item.name} />
              </label>
              {dialog.action === "upload" && (
                <label className="block rounded-xl border border-dashed border-line p-4 wrap-anywhere"
                  onDragOver={event => event.preventDefault()} onDrop={event => {
                    event.preventDefault();
                    if (!locked.current) setFile(event.dataTransfer.files[0]);
                  }}>
                  Drop a PDF here or choose a file (5 MB maximum)
                  <input className="field" type="file" accept="application/pdf,.pdf"
                    onChange={event => setFile(event.target.files?.[0])} />
                  {file && <span className="mt-2 block text-muted">{file.name} · {formatSize(file.size)}</span>}
                </label>
              )}
              {error && <Feedback state="error">{error}</Feedback>}
              <div className="flex flex-wrap justify-end gap-3">
                <button className="secondary" type="button" onClick={() => open(null)}>Cancel</button>
                <button className="primary">{busy ? "Saving…" : dialog.action === "upload" ? "Upload" : "Save name"}</button>
              </div>
            </fieldset>
          </form>
        </Dialog>
      )}
    </>
  );
}
