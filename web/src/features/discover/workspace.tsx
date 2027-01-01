"use client";

import { useMemo, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, ExternalLink, RefreshCw, Search, Trash2, BriefcaseBusiness } from "lucide-react";
import { Editor } from "../applications/editor";
import { ApplyFlow } from "./apply-flow";
import { AlertCentre } from "./alert-centre";
import { useAlertStorage } from "./alert-storage";
import { mergeAlertScan } from "./alerts";
import { ProfileEditor } from "./profile-editor";
import { MatchDetails } from "./match-details";
import { rankJobs, savedProfile, type Experience, type Profile } from "./recommendations";
import type { ResumeChoice } from "../resumes/model";
import { mutateApplication } from "@/server/application-actions";
import { discoverJobs } from "@/server/job-discovery-actions";
import type { ApplicationFields, ApplicationSummary } from "@/types/application";
import { boardFromLink, boardKey, captureJob, catalogStorage, filterJobs, maxBoards, maxBookmarks, trackedJob, type Feed, type Job } from "./model";

const storageEvent = "jobtrack-discover-preferences";
function subscribe(callback: () => void) {
  window.addEventListener(storageEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(storageEvent, callback);
    window.removeEventListener("storage", callback);
  };
}
const empty = () => "{}";
const defaultFilters = { query: "", location: "", mode: "", days: "", bookmarked: false, hideTracked: false };

export function DiscoverWorkspace({ owner, records, today, choices }: { owner: string; records: ApplicationSummary[]; today: string; choices: ResumeChoice[] | null }) {
  const router = useRouter();
  const storageKey = "jobtrack:discover:v1:" + owner;
  const raw = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(storageKey) ?? "{}"; } catch { return "{}"; }
  }, empty);
  const prefs = useMemo(() => catalogStorage(raw), [raw]);
  const profileKey = "jobtrack:recommendations:v1:" + owner;
  const profileRaw = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(profileKey) ?? "{}"; } catch { return "{}"; }
  }, empty);
  const profile = useMemo(() => savedProfile(profileRaw), [profileRaw]);
  const alerts = useAlertStorage(owner);
  const hasProfile = !!(profile.skills.length || profile.role || profile.location || profile.mode || profile.experience);
  const [recommendedOnly, setRecommendedOnly] = useState(false);
  const [level, setLevel] = useState<Experience>("");
  const [order, setOrder] = useState("match");
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [refreshedAt, setRefreshedAt] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const [filters, setFilters] = useState(defaultFilters);
  const [limit, setLimit] = useState(24);
  const [loading, startRefresh] = useTransition();
  const [saving, startSave] = useTransition();
  const [selected, setSelected] = useState<Job | null>(null);
  const [applyJob, setApplyJob] = useState<Job | null>(null);
  const [saveError, setSaveError] = useState("");
  const request = useRef("");
  const locked = useRef(false);
  const refreshLocked = useRef(false);
  const filtered = useMemo(() => filterJobs(feeds.filter(feed => prefs.boards.some(board => boardKey(board) === boardKey(feed.board))),
    filters, prefs.bookmarks, records, refreshedAt), [feeds, prefs, filters, records, refreshedAt]);
  const jobs = useMemo(() => {
    const ranked = rankJobs(filtered, profile, recommendedOnly && hasProfile, level);
    if (order === "recent" || !hasProfile) {
      const index = new Map(filtered.map((job, idx) => [job.id, idx]));
      ranked.sort((a, b) => (index.get(a.job.id) ?? 0) - (index.get(b.job.id) ?? 0));
    }
    return ranked;
  }, [filtered, profile, recommendedOnly, hasProfile, level, order]);

  function saveProfile(next?: Profile) {
    try {
      if (next) localStorage.setItem(profileKey, JSON.stringify(next));
      else localStorage.removeItem(profileKey);
      window.dispatchEvent(new Event(storageEvent));
      setLimit(24); setError(""); setNotice("");
      setProfileNotice(next ? "Recommendation profile saved in this browser." : "Recommendation profile cleared.");
      if (!next) setRecommendedOnly(false);
      return true;
    } catch { setError("Browser storage is unavailable. Enable it to save or clear your recommendation profile."); return false; }
  }

  function persist(next: typeof prefs) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      window.dispatchEvent(new Event(storageEvent));
      return true;
    } catch { setError("Browser storage is unavailable. Enable local storage to keep employer boards and bookmarks."); return false; }
  }
  function addBoard(event: FormEvent) {
    event.preventDefault();
    setError(""); setNotice("");
    const board = boardFromLink(link.trim(), name.trim());
    if (!board) return setError("Enter a company name and its public Greenhouse or Lever board URL, not an individual job link.");
    if (prefs.boards.length >= maxBoards) return setError("Remove a board before adding another.");
    if (prefs.boards.some(item => boardKey(item) === boardKey(board))) return setError("This employer board is already added.");
    if (persist({ ...prefs, boards: [...prefs.boards, board] })) { setName(""); setLink(""); }
  }
  function removeBoard(key: string) {
    if (!persist({ ...prefs, boards: prefs.boards.filter(board => boardKey(board) !== key) })) return;
    setFeeds(current => current.filter(feed => boardKey(feed.board) !== key));
  }
  function refresh() {
    if (refreshLocked.current || loading || !prefs.boards.length) return;
    refreshLocked.current = true;
    setError(""); setNotice("");
    const requested = prefs.boards;
    const updateAlerts = (result: Feed[], failed = false) => alerts.update(current => {
      if (!current.preferences.enabled) return current;
      // Preferences and selected boards may have changed in another tab
      // during the request; match against the current browser settings.
      const catalog = catalogStorage(localStorage.getItem(storageKey) ?? "{}");
      const active = requested.filter(board => catalog.boards.some(item => boardKey(item) === boardKey(board)));
      const latestProfile = savedProfile(localStorage.getItem(profileKey) ?? "{}");
      return mergeAlertScan(current, result, active, latestProfile, records, Date.now(), failed);
    });
    startRefresh(async () => {
      try {
        const result = await discoverJobs(requested);
        if (result.error) { setError(result.error); await updateAlerts([], true); return; }
        setFeeds(result.feeds);
        setRefreshedAt(Date.now());
        setLimit(24);
        await updateAlerts(result.feeds);
      } catch { setError("Could not refresh jobs. Try again later."); await updateAlerts([], true); }
      finally { refreshLocked.current = false; }
    });
  }
  function bookmark(job: Job) {
    const active = prefs.bookmarks.includes(job.id);
    if (!active && prefs.bookmarks.length >= maxBookmarks) return setError("Bookmark limit reached. Remove a bookmark first.");
    persist({ ...prefs, bookmarks: active ? prefs.bookmarks.filter(id => id !== job.id) : [...prefs.bookmarks, job.id] });
  }
  function capture(job: Job) {
    request.current = crypto.randomUUID();
    setSaveError(""); setNotice(""); setSelected(job);
  }
  function save(fields: ApplicationFields, recruiterId?: string | null, resumeId?: string | null) {
    if (locked.current) return;
    locked.current = true; setSaveError("");
    startSave(async () => {
      try {
        const result = await mutateApplication({ action: "save", fields, recruiterId, resumeId, requestId: request.current });
        if (result.error) { setSaveError(result.error); return; }
        setSelected(null); setNotice("Application saved. Find it in Applications."); router.refresh();
      } catch { setSaveError("Could not confirm the save. Check Applications before retrying."); }
      finally { locked.current = false; }
    });
  }
  function filter<K extends keyof typeof filters>(key: K, value: typeof filters[K]) {
    setFilters(current => ({ ...current, [key]: value })); setLimit(24);
  }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-semibold tracking-tight">Discover Jobs</h1>
        <p className="mt-1 text-sm text-muted">Find open roles from employers you follow, apply and track them without retyping the details.</p></div>
      <button className="primary inline-flex items-center gap-2" type="button" onClick={refresh} disabled={loading || !prefs.boards.length}>
        <RefreshCw size={16} aria-hidden className={loading ? "animate-spin" : ""} />{loading ? "Refreshing…" : "Refresh jobs"}
      </button>
    </header>
    <nav aria-label="Discover sections" className="flex flex-wrap gap-x-5 gap-y-2 border-b border-line pb-3 text-sm font-medium text-brand">
      <a className="underline underline-offset-4" href="#employer-boards">Employer boards</a>
      <a className="underline underline-offset-4" href="#recommendation-profile">Recommendation profile</a>
      <a className="underline underline-offset-4" href="#job-results">Job results</a>
      <a className="underline underline-offset-4" href="#job-alerts">Job alerts</a>
    </nav>
    <AlertCentre state={alerts.state} error={alerts.error} update={alerts.update} profile={profile} boards={prefs.boards}
      feeds={feeds} records={records} loading={loading} refresh={refresh} apply={setApplyJob} />
    {profileNotice && <p role="status" className="text-sm text-muted">{profileNotice}</p>}
    <ProfileEditor key={profileRaw} profile={profile} choices={choices} persist={next => saveProfile(next)} clear={() => saveProfile()} />
    <section id="employer-boards" className="scroll-mt-4 rounded-card border border-line bg-panel p-4 sm:p-5 space-y-3" aria-label="Employer boards">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Employer boards</h2><span className="text-sm text-muted">{prefs.boards.length}/{maxBoards} connected</span></div>
      <p className="text-sm text-muted">Add public Greenhouse or Lever careers pages. Boards and bookmarks stay in this browser profile for your account.</p>
      <form onSubmit={addBoard} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-end">
        <label className="min-w-0 text-sm">Employer name<input className="field" value={name} onChange={e => setName(e.target.value)} maxLength={120} required disabled={loading} placeholder="Company name" /></label>
        <label className="min-w-0 text-sm">Public board URL<input className="field" type="url" value={link} onChange={e => setLink(e.target.value)} maxLength={2048} required disabled={loading} placeholder="https://job-boards.greenhouse.io/company" /></label>
        <button className="secondary" type="submit" disabled={loading || prefs.boards.length >= maxBoards}>Add board</button>
      </form>
      {prefs.boards.length > 0 && <ul className="divide-y divide-line">
        {prefs.boards.map(board => {
          const feed = feeds.find(item => boardKey(item.board) === boardKey(board));
          return <li className="flex items-center justify-between gap-2 py-3 text-sm" key={boardKey(board)}>
            <div className="min-w-0"><p className="font-medium wrap-anywhere">{board.name} <span className="font-normal text-muted">· {board.provider}</span></p>
              <p className="text-muted wrap-anywhere">{board.slug} · {feed?.error ?? (feed ? feed.jobs.length + " loaded" + (feed.limited ? " (limited to first 100)" : "") : "Not refreshed yet")}</p>
              {feed?.fetchedAt && <p className="text-xs text-muted">Retrieved {new Date(feed.fetchedAt).toLocaleString()}</p>}</div>
            <button className="secondary p-2" type="button" disabled={loading} aria-label={"Remove board " + board.name} onClick={() => removeBoard(boardKey(board))}><Trash2 size={16} aria-hidden /></button>
          </li>;
        })}
      </ul>}
      <p className="text-xs text-muted">Only selected employer feeds are searched. No LinkedIn, Naukri or Indeed scraping; no background requests or automated submissions.</p>
    </section>
    {error && <p role="alert" className="rounded-xl border border-line p-3 text-sm">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-line p-3 text-sm">{notice} <Link href="/dashboard/applications" className="text-brand underline">Open applications</Link></p>}
    <section aria-label="Search jobs" className="rounded-card border border-line bg-panel p-4 sm:p-5 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm">Search jobs<div className="relative"><Search size={16} className="absolute left-3 top-4 text-muted" aria-hidden /><input className="field pl-9" type="search" value={filters.query} onChange={e => filter("query",e.target.value)} placeholder="Salesforce, Apex, developer" maxLength={120} /></div></label>
        <label className="text-sm">Location<input className="field" value={filters.location} onChange={e => filter("location",e.target.value)} placeholder="Ahmedabad, India" maxLength={120} /></label>
        <label className="text-sm">Work mode<select className="field" value={filters.mode} onChange={e => filter("mode",e.target.value)}><option value="">All modes</option><option>Remote</option><option>Hybrid</option><option>On-site</option><option>Unknown</option></select></label>
        <label className="text-sm">Posting activity<select className="field" value={filters.days} onChange={e => filter("days",e.target.value)}><option value="">Any date</option><option value="7">Past 7 days</option><option value="30">Past 30 days</option></select></label>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={filters.bookmarked} onChange={e => filter("bookmarked",e.target.checked)} /> Bookmarked only</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={filters.hideTracked} onChange={e => filter("hideTracked",e.target.checked)} /> Hide tracked jobs</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={recommendedOnly && hasProfile} disabled={!hasProfile} onChange={e => { setRecommendedOnly(e.target.checked); setLimit(24); }} /> Relevant to my profile</label>
        <button className="text-brand underline" type="button" onClick={() => { setFilters(defaultFilters); setRecommendedOnly(false); setLevel(""); setLimit(24); }}>Clear filters</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Experience level (title-based)<select className="field" value={level} onChange={e => { setLevel(e.target.value as Experience); setLimit(24); }}><option value="">Any level</option><option value="Entry">Entry / intern / trainee</option><option>Mid</option><option>Senior</option><option>Unknown</option></select></label>
        <label className="text-sm">Sort jobs<select className="field" value={order} onChange={e => { setOrder(e.target.value); setLimit(24); }}><option value="match">Best skill match</option><option value="recent">Most recent activity</option></select></label>
      </div>
      {hasProfile && <p className="text-xs text-muted">Skill coverage = matched recognized mentions ÷ recognized skill mentions in available posting text. Unconfirmed terms are suggestions to review, not proven requirements. Missing descriptions are unscored.</p>}
    </section>
    <section id="job-results" aria-label="Discovered jobs" aria-busy={loading} className="scroll-mt-4 space-y-3">
      <h2 aria-live="polite" className="font-semibold">{jobs.length} matching jobs</h2>
      {!jobs.length && <div className="rounded-card border border-dashed border-line p-8 text-center"><BriefcaseBusiness className="mx-auto mb-3 text-muted" size={30} aria-hidden />
        <p className="font-medium">{loading ? "Retrieving public job feeds…" : !prefs.boards.length ? "Add an employer to discover jobs" : !feeds.length ? "Refresh your boards to load open positions" : "No matching jobs"}</p>
        <p className="mt-1 text-sm text-muted">{feeds.length ? "Try adjusting filters or check the status of your employer boards." : "We only make requests when you choose Refresh jobs."}</p></div>}
      <div className="grid gap-3 lg:grid-cols-2">
        {jobs.slice(0, limit).map(({job, match}) => {
          const tracked = trackedJob(job, records);
          const marked = prefs.bookmarks.includes(job.id);
          return <article key={job.id} className="flex min-w-0 flex-col gap-3 rounded-card border border-line bg-panel p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><p className="text-sm font-medium text-muted wrap-anywhere">{job.company}</p>
                <h3 className="text-lg font-semibold wrap-anywhere">{job.role}</h3></div>
              <button className="secondary p-2 shrink-0" type="button" aria-label={(marked ? "Remove bookmark " : "Bookmark ") + job.role} aria-pressed={marked} onClick={() => bookmark(job)}><Bookmark size={17} fill={marked ? "currentColor" : "none"} aria-hidden /></button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-muted"><span className="rounded-lg bg-paper px-2 py-1 wrap-anywhere">{job.location || "Location not supplied"}</span><span className="rounded-lg bg-paper px-2 py-1">{job.mode ?? "Work mode unknown"}</span>
              {job.date && <span className="rounded-lg bg-paper px-2 py-1">{job.dateKind} {job.date.slice(0,10)}</span>}</div>
            {job.description && <p className="line-clamp-3 text-sm text-muted wrap-anywhere">{job.description}</p>}
            {hasProfile && <MatchDetails match={match} />}
            <div className="mt-auto flex flex-wrap gap-2 items-center">
              <a className="secondary inline-flex items-center gap-1" href={job.url} target="_blank" rel="noopener noreferrer">View posting <ExternalLink size={14} aria-hidden /></a>
              {tracked ? <Link className="secondary text-brand" href={"/dashboard/applications?application=" + tracked.id}>Tracked · {tracked.status}</Link> :
                <button className="secondary" type="button" onClick={() => capture(job)}>Capture application</button>}
              {(!tracked || tracked.status === "Saved") && <button className="primary" type="button" onClick={() => setApplyJob(job)}>Apply & track</button>}
            </div>
          </article>;
        })}
      </div>
      {jobs.length > limit && <button type="button" className="secondary" onClick={() => setLimit(current => current + 24)}>Show more jobs</button>}
    </section>
    {applyJob && <ApplyFlow key={applyJob.id} job={applyJob} tracked={trackedJob(applyJob, records)} today={today} close={() => setApplyJob(null)} refresh={() => router.refresh()} />}
    {selected && <Editor key={selected.id} capture captureDraft={captureJob(selected)} records={records} today={today} demo={false}
      busy={saving} failure={saveError} close={() => { if (!locked.current) setSelected(null); }} save={save} />}
  </div>;
}
