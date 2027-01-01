"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Building2, ExternalLink, MapPin, Search } from "lucide-react";
import { searchJooble } from "@/server/jooble-actions";
import type { ApplicationSummary } from "@/types/application";
import { joobleMaxPage, jooblePageSize, jooblePosting, type JoobleQuery, type JoobleResult } from "./jooble-model";
import { rankJobs, type Profile } from "./recommendations";
import { MatchDetails } from "./match-details";
import type { Job } from "./model";

export function JoobleSearch({ enabled, profile, records, capture }: {
  enabled: boolean; profile: Profile; records: ApplicationSummary[]; capture: (job: Job) => void;
}) {
  const [keywords, setKeywords] = useState("");
  const [location, setLocation] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Extract<JoobleResult, { ok: true }> | null>(null);
  const [submitted, setSubmitted] = useState<JoobleQuery | null>(null);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const hasProfile = !!(profile.role || profile.skills.length);
  const ranked = result ? hasProfile ? rankJobs(result.jobs, profile, false, "") : result.jobs.map(job => ({ job, match: null })) : [];

  async function run(query: JoobleQuery) {
    if (!enabled || locked.current) return;
    locked.current = true; setPending(true); setError(""); setResult(null); setSubmitted(query);
    try {
      const next = await searchJooble(query);
      if (next.ok) setResult(next); else setError(next.error);
    } catch { setError("Search could not be completed. Try again later."); }
    finally { locked.current = false; setPending(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); void run({ keywords, location, page: 1 });
  }

  return <section aria-label="India job search" className="space-y-4">
    <div className="rounded-xl border border-line bg-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Search jobs across India</h2>
        <a className="text-xs text-brand underline" href="https://in.jooble.org/" target="_blank" rel="noopener noreferrer">Powered by Jooble <ExternalLink size={12} className="inline" aria-hidden /></a>
      </div>
      <p className="mt-1 text-sm text-muted">Search indexed listings beyond your connected employer boards. Results depend on provider coverage.</p>
      {!enabled ? <p role="status" className="mt-4 rounded-lg bg-paper p-3 text-sm text-muted">India search is not configured. Contact the site administrator to enable it.</p> :
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <label className="text-sm">Job keyword<input className="field" value={keywords} onChange={e => setKeywords(e.target.value)} placeholder="Salesforce Developer" maxLength={120} required disabled={pending} /></label>
          <label className="text-sm">Search location<input className="field" value={location} onChange={e => setLocation(e.target.value)} placeholder="Ahmedabad, India" maxLength={120} required disabled={pending} /></label>
          <button type="submit" className="primary inline-flex items-center justify-center gap-2" disabled={pending || !keywords.trim() || !location.trim()}><Search size={16} aria-hidden />{pending ? "Searching…" : "Search jobs"}</button>
          {hasProfile && <button type="button" disabled={pending} className="justify-self-start text-sm text-brand underline" onClick={() => { setKeywords(profile.role); setLocation(profile.location || "India"); }}>Use my profile</button>}
        </form>}
    </div>
    {error && <p role="alert" className="rounded-lg border border-line bg-panel p-3 text-sm">{error}</p>}
    {pending && <p role="status" className="text-sm text-muted">Searching Jooble…</p>}
    {result && submitted && <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold" aria-live="polite">{result.jobs.length} listings on this page</h3>
        <span className="text-xs text-muted">Provider reports {result.total.toLocaleString("en-IN")} results · Page {result.page} · {hasProfile ? "Profile-ranked on this page" : "Provider order"}</span>
      </div>
      <p className="text-sm text-muted wrap-anywhere">{submitted.keywords} · {submitted.location}</p>
      {!result.jobs.length && <div className="rounded-xl border border-line bg-panel p-8 text-center text-sm text-muted">No usable listings on this page. Try a broader keyword or location.</div>}
      {ranked.map(({job, match}) => {
        const tracked = records.find(record => jooblePosting(record.url)?.id === job.id);
        return <article key={job.id} className="rounded-xl border border-line bg-panel p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <div className="metric-icon flex size-11 shrink-0 items-center justify-center rounded-lg"><Building2 size={22} aria-hidden /></div>
            <div className="min-w-0"><h4 className="text-lg font-semibold wrap-anywhere">{job.role}</h4><p className="text-sm text-muted wrap-anywhere">{job.company} · Jooble</p></div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-muted"><span className="inline-flex items-center gap-1 rounded-lg bg-paper px-2 py-1"><MapPin size={14} aria-hidden />{job.location || "Location not supplied"}</span>{job.date && <span className="rounded-lg bg-paper px-2 py-1">Updated {job.date}</span>}</div>
          {job.description && <p className="line-clamp-3 text-sm text-muted wrap-anywhere">{job.description}</p>}
          {match && <MatchDetails match={match} />}
          <div className="flex flex-wrap items-center gap-2">
            <a className="secondary inline-flex items-center gap-1" href={job.url} target="_blank" rel="noopener noreferrer">View posting <ExternalLink size={14} aria-hidden /></a>
            {tracked ? <Link className="secondary text-brand" href={"/dashboard/applications?application=" + tracked.id}>Tracked · {tracked.status}</Link> : <button className="primary" type="button" onClick={() => capture(job)}>Capture application</button>}
          </div>
        </article>;
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="secondary" disabled={result.page <= 1} onClick={() => void run({ ...submitted, page: result.page - 1 })}>Previous page</button>
        <p className="text-xs text-muted">Up to {joobleMaxPage} pages per search. Each page uses the shared allowance.</p>
        <button type="button" className="secondary" disabled={result.page >= joobleMaxPage || result.page * jooblePageSize >= result.total} onClick={() => void run({ ...submitted, page: result.page + 1 })}>Next page</button>
      </div>
    </div>}
  </section>;
}
