"use client";

import { useMemo, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, ExternalLink, RefreshCw, Search, Trash2, BriefcaseBusiness, Bell, Building2, MapPin, SlidersHorizontal, Sparkles } from "lucide-react";
import { Editor } from "../applications/editor";
import { ApplyFlow } from "./apply-flow";
import { AlertCentre } from "./alert-centre";
import { useAlertClock, useAlertStorage } from "./alert-storage";
import { mergeAlertScan, reviewAlerts, unreadAlerts } from "./alerts";
import { ProfileEditor } from "./profile-editor";
import { JoobleSearch } from "./jooble-search";
import { MatchDetails } from "./match-details";
import { rankJobs, savedProfile, type Experience, type Profile } from "./recommendations";
import type { ResumeChoice } from "../resumes/model";
import { mutateApplication } from "@/server/application-actions";
import { discoverJobs } from "@/server/job-discovery-actions";
import type { ApplicationFields, ApplicationSummary } from "@/types/application";
import { boardFromLink, boardKey, boardPage, supportsAlerts, captureJob, catalogStorage, filterJobs, maxBoards, maxBookmarks, trackedJob, type Feed, type Job } from "./model";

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
const sections = [
  { id: "job-results", label: "Job results", icon: BriefcaseBusiness },
  { id: "india-search", label: "India search", icon: Search },
  { id: "recommendation-profile", label: "Recommendation profile", icon: Sparkles },
  { id: "employer-boards", label: "Employer boards", icon: Building2 },
  { id: "job-alerts", label: "Job alerts", icon: Bell },
] as const;
function subscribeSection(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}
function currentSection() {
  return sections.find(section => "#" + section.id === window.location.hash)?.id ?? "job-results";
}
const initialSection = () => "job-results" as const;
const defaultFilters = { query: "", location: "", mode: "", days: "", bookmarked: false, hideTracked: false };

export function DiscoverWorkspace({ owner, records, today, choices, joobleEnabled }: { owner: string; records: ApplicationSummary[]; today: string; choices: ResumeChoice[] | null; joobleEnabled: boolean }) {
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
  const now = useAlertClock();
  const activeSection = useSyncExternalStore(subscribeSection, currentSection, initialSection);
  const refreshable = prefs.boards.filter(board => board.provider !== "Ashby");
  const alertBoards = prefs.boards.filter(supportsAlerts);
  const unread = unreadAlerts(alerts.state, now);
  const hasProfile = !!(profile.skills.length || profile.role);
  const [recommendedOnly, setRecommendedOnly] = useState(true);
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
    filters, prefs.bookmarks, records, refreshedAt).filter(job => !job.expiresAt || job.expiresAt > Math.max(now, refreshedAt)), [feeds, prefs, filters, records, refreshedAt, now]);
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
      if (JSON.stringify(next ?? savedProfile("{}")) !== JSON.stringify(profile)) void alerts.update(reviewAlerts);
      setLimit(24); setError(""); setNotice("");
      setProfileNotice(next ? "Recommendation profile saved in this browser." : "Recommendation profile cleared.");
      setRecommendedOnly(!!next);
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
    if (!board) return setError("Enter a company name and its public Greenhouse or Lever board URL, Ashby board URL, or Himalayas company URL, not an individual job link.");
    if (prefs.boards.length >= maxBoards) return setError("Remove a board before adding another.");
    if (prefs.boards.some(item => boardKey(item) === boardKey(board))) return setError("This employer board is already added.");
    if (persist({ ...prefs, boards: [...prefs.boards, board] })) { setName(""); setLink(""); }
  }
  function removeBoard(key: string) {
    if (!persist({ ...prefs, boards: prefs.boards.filter(board => boardKey(board) !== key) })) return;
    setFeeds(current => current.filter(feed => boardKey(feed.board) !== key));
  }
  function refresh() {
    if (refreshLocked.current || loading || !refreshable.length) return;
    refreshLocked.current = true;
    setError(""); setNotice("");
    const requested = refreshable;
    const updateAlerts = (result: Feed[], failed = false) => alerts.update(current => {
      if (!current.preferences.enabled) return current;
      // Preferences and selected boards may have changed in another tab
      // during the request; match against the current browser settings.
      const catalog = catalogStorage(localStorage.getItem(storageKey) ?? "{}");
      const active = requested.filter(supportsAlerts).filter(board => catalog.boards.some(item => boardKey(item) === boardKey(board)));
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
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Discover Jobs</h1>
        <p className="mt-1 text-sm text-muted">Find relevant openings from employer boards and India-wide search.</p></div>
      <button className="primary inline-flex items-center gap-2" type="button" onClick={refresh} disabled={loading || !refreshable.length}>
        <RefreshCw size={16} aria-hidden className={loading ? "animate-spin" : ""} />{loading ? "Refreshing…" : "Refresh jobs"}
      </button>
    </header>
    <nav aria-label="Discover sections" className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1 rounded-xl border border-line bg-panel p-1.5">
      {sections.map(({id, label, icon: Icon}) => <a key={id} href={"#" + id}
        aria-current={activeSection === id ? "location" : undefined}
        className={"flex min-w-0 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors " +
          (activeSection === id ? "bg-brand text-panel" : "text-muted hover:bg-paper hover:text-ink")}>
        <Icon size={16} className="shrink-0" aria-hidden /><span>{label}</span>
        {id === "job-alerts" && unread > 0 && <span aria-hidden className="rounded-full bg-lime px-1.5 text-xs font-semibold text-[#173b31]">{unread}</span>}
      </a>)}
    </nav>
    {error && <p role="alert" className="rounded-lg border border-line bg-panel p-3 text-sm">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-line bg-panel p-3 text-sm">{notice} <Link href="/dashboard/applications" className="text-brand underline">Open applications</Link></p>}
    <div hidden={activeSection !== "india-search"}>
      <JoobleSearch enabled={joobleEnabled} profile={profile} records={records} capture={capture} />
    </div>
    <div hidden={activeSection !== "job-alerts"}>
      <AlertCentre state={alerts.state} error={alerts.error} update={alerts.update} profile={profile} boards={alertBoards}
        feeds={feeds} records={records} loading={loading} refresh={refresh} apply={setApplyJob} />
    </div>
    <div hidden={activeSection !== "recommendation-profile"}>
      {profileNotice && <p role="status" className="mb-3 rounded-lg border border-line bg-panel p-3 text-sm text-brand">{profileNotice}</p>}
      <ProfileEditor key={profileRaw} profile={profile} choices={choices} persist={next => saveProfile(next)} clear={() => saveProfile()} />
    </div>
    <div hidden={activeSection !== "employer-boards"}>
    <section id="employer-boards" className="scroll-mt-4 rounded-xl border border-line bg-panel p-4 sm:p-5 space-y-4" aria-label="Employer boards">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Employer boards</h2><span className="text-sm text-muted">{prefs.boards.length}/{maxBoards} connected</span></div>
      <p className="text-sm text-muted">Connect Greenhouse, Lever or Himalayas employers. Save Ashby board links to open and capture jobs directly.</p>
      <form onSubmit={addBoard} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-end">
        <label className="min-w-0 text-sm">Employer name<input className="field" value={name} onChange={e => setName(e.target.value)} maxLength={120} required disabled={loading} placeholder="Company name" /></label>
        <label className="min-w-0 text-sm">Public board URL<input className="field" type="url" value={link} onChange={e => setLink(e.target.value)} maxLength={2048} required disabled={loading} placeholder="https://job-boards.greenhouse.io/company" /></label>
        <button className="primary" type="submit" disabled={loading || prefs.boards.length >= maxBoards}>Add board</button>
      </form>
      {prefs.boards.length > 0 && <ul className="divide-y divide-line">
        {prefs.boards.map(board => {
          const feed = feeds.find(item => boardKey(item.board) === boardKey(board));
          return <li className="flex flex-wrap items-center gap-2 py-3 text-sm" key={boardKey(board)}>
            <div className="min-w-0 flex-1"><p className="font-medium wrap-anywhere">{board.name} <span className="font-normal text-muted">· {board.provider}</span></p>
              <p className="text-muted wrap-anywhere">{board.slug} · {board.provider === "Ashby" ? "Link only · open and capture a posting" : feed?.error ?? (feed ? feed.jobs.length + " loaded" + (feed.limited ? " (first page / limited feed)" : "") : "Not refreshed yet")}</p>
              {feed?.fetchedAt && <p className="text-xs text-muted">Retrieved {new Date(feed.fetchedAt).toLocaleString()}</p>}</div>
            {boardPage(board) && <a className="secondary shrink-0" href={boardPage(board)!} target="_blank" rel="noopener noreferrer">Open board <ExternalLink size={14} className="inline" aria-hidden /></a>}
            <button className="secondary p-2" type="button" disabled={loading} aria-label={"Remove board " + board.name} onClick={() => removeBoard(boardKey(board))}><Trash2 size={16} aria-hidden /></button>
          </li>;
        })}
      </ul>}
      <p className="text-xs text-muted">Board selections and bookmarks stay in this browser for your account. Greenhouse and Lever load up to 100 postings; Himalayas loads the first 20 India-filtered remote jobs. Ashby is link-only: open a posting and use the browser capture extension or copy its link into Applications. New providers do not generate alerts yet.</p>
    </section>
    </div>
    <div hidden={activeSection !== "job-results"}>
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="metric-icon rounded-lg p-2.5 shrink-0"><Sparkles size={20} aria-hidden /></div>
          <div className="min-w-0">
            <p className="text-sm font-semibold wrap-anywhere">{profile.role || (hasProfile ? "Your recommendation profile" : "Personalize your search")}</p>
            <p className="text-xs text-muted wrap-anywhere">{hasProfile ? [profile.location, profile.experience, profile.mode, profile.skills.length + " confirmed skills"].filter(Boolean).join(" · ") : "Add preferred roles, locations and skills to find better matches."}</p>
          </div>
        </div>
        <a href="#recommendation-profile" className="secondary shrink-0">{hasProfile ? "Edit profile" : "Set up profile"}</a>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <p><strong className="text-ink">{prefs.boards.length}</strong> connected {prefs.boards.length === 1 ? "board" : "boards"}{feeds.length > 0 && <> · {feeds.filter(feed => !feed.error).length} refreshed{feeds.some(feed => feed.error) && <> · {feeds.filter(feed => feed.error).length} unavailable</>}</>}</p>
        <a href="#employer-boards" className="text-brand underline">Manage sources</a>
      </div>
    <section aria-label="Search jobs" className="rounded-xl border border-line bg-panel p-4 sm:p-5 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Search jobs<div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden /><input className="field pl-9" type="search" value={filters.query} onChange={e => filter("query",e.target.value)} placeholder="Salesforce, Apex, developer" maxLength={120} /></div></label>
        <label className="text-sm">Location<input className="field" value={filters.location} onChange={e => filter("location",e.target.value)} placeholder="Ahmedabad, India" maxLength={120} /></label>
      </div>
      <details className="border-t border-line pt-3">
        <summary className="flex items-center gap-2 text-sm font-medium text-brand"><SlidersHorizontal size={16} aria-hidden /> More filters</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Work mode<select className="field" value={filters.mode} onChange={e => filter("mode",e.target.value)}><option value="">All modes</option><option>Remote</option><option>Hybrid</option><option>On-site</option><option>Unknown</option></select></label>
        <label className="text-sm">Posting activity<select className="field" value={filters.days} onChange={e => filter("days",e.target.value)}><option value="">Any date</option><option value="7">Past 7 days</option><option value="30">Past 30 days</option></select></label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={filters.bookmarked} onChange={e => filter("bookmarked",e.target.checked)} /> Bookmarked only</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={filters.hideTracked} onChange={e => filter("hideTracked",e.target.checked)} /> Hide tracked jobs</label>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Experience level (title-based)<select className="field" value={level} onChange={e => { setLevel(e.target.value as Experience); setLimit(24); }}><option value="">Any level</option><option value="Entry">Entry / intern / trainee</option><option>Mid</option><option>Senior</option><option>Unknown</option></select></label>
        <label className="text-sm">Sort jobs<select className="field" value={order} onChange={e => { setOrder(e.target.value); setLimit(24); }}><option value="match">Best profile match</option><option value="recent">Most recent activity</option></select></label>
      </div>
      </details>
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <button type="button" className={!(recommendedOnly && hasProfile) ? "primary" : "secondary"} aria-pressed={!(recommendedOnly && hasProfile)} onClick={() => { setRecommendedOnly(false); setLimit(24); }}>All jobs</button>
        <button type="button" className={recommendedOnly && hasProfile ? "primary" : "secondary"} disabled={!hasProfile} aria-pressed={recommendedOnly && hasProfile} onClick={() => { setRecommendedOnly(true); setLimit(24); }}>Recommended</button>
        <button className="ml-auto text-brand underline text-sm" type="button" onClick={() => { setFilters(defaultFilters); setRecommendedOnly(false); setLevel(""); setLimit(24); }}>Clear filters</button>
        {hasProfile && <button type="button" className="text-brand underline text-sm" onClick={() => { setFilters({...defaultFilters, location: profile.location, mode: profile.mode}); setLevel(""); setRecommendedOnly(true); setLimit(24); }}>Use my preferences</button>}
      </div>
    </section>
    <section id="job-results" aria-label="Discovered jobs" aria-busy={loading} className="scroll-mt-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 aria-live="polite" className="text-lg font-semibold">{jobs.length} matching jobs</h2><p className="text-xs text-muted">{recommendedOnly && hasProfile ? filtered.length + " searched · " : ""}{order === "match" && hasProfile ? "Best profile match" : "Recent activity"}</p></div>
      {!jobs.length && <div className="rounded-xl border border-line bg-panel py-12 px-5 text-center"><BriefcaseBusiness className="mx-auto mb-3 text-muted" size={30} aria-hidden />
        <p className="font-medium">{loading ? "Retrieving public job feeds…" : !refreshable.length ? "Connect a refreshable employer to discover jobs" : !feeds.length ? "Refresh your boards to load open positions" : "No matching jobs"}</p>
        <p className="mt-1 text-sm text-muted">{feeds.length ? "Try fewer search terms or connect employers that hire for your preferred role." : "JobTrack fetches openings only when you refresh your connected boards."}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {!refreshable.length ? <a href="#employer-boards" className="primary">Connect a board</a> : !feeds.length ? <button type="button" className="primary" disabled={loading} onClick={refresh}>Load jobs</button> : <button className="secondary" type="button" onClick={() => { setFilters(defaultFilters); setRecommendedOnly(false); setLevel(""); setLimit(24); }}>Reset search</button>}
          {feeds.length > 0 && <a href="#employer-boards" className="secondary">Review sources</a>}
          <a href="#india-search" className="secondary">Search across India</a>
        </div></div>}
      <div className="grid gap-3">
        {jobs.slice(0, limit).map(({job, match}) => {
          const tracked = trackedJob(job, records);
          const marked = prefs.bookmarks.includes(job.id);
          return <article key={job.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-panel p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-3">
                <div aria-hidden className="metric-icon flex size-11 shrink-0 items-center justify-center rounded-lg"><Building2 size={22} /></div>
                <div className="min-w-0"><h3 className="text-lg font-semibold wrap-anywhere">{job.role}</h3>
                <p className="text-sm text-muted wrap-anywhere">{job.company}{job.origin === "Himalayas" && <> · <a href={job.url} target="_blank" rel="noopener noreferrer" className="text-brand underline">Himalayas</a></>}</p></div>
              </div>
              <button className="secondary p-2 shrink-0" type="button" aria-label={(marked ? "Remove bookmark " : "Bookmark ") + job.role} aria-pressed={marked} onClick={() => bookmark(job)}><Bookmark size={17} fill={marked ? "currentColor" : "none"} aria-hidden /></button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-muted"><span className="inline-flex items-center gap-1 rounded-lg bg-paper px-2 py-1 wrap-anywhere"><MapPin size={14} aria-hidden className="shrink-0" />{job.location || "Location not supplied"}</span><span className="rounded-lg bg-paper px-2 py-1">{job.mode ?? "Work mode unknown"}</span>
              {job.date && <span className="rounded-lg bg-paper px-2 py-1">{job.dateKind} {job.date.slice(0,10)}</span>}</div>
            {job.description && <p className="line-clamp-3 text-sm text-muted wrap-anywhere">{job.description}</p>}
            {hasProfile && <MatchDetails match={match} />}
            <div className="mt-auto flex flex-wrap gap-2 items-center">
              <a className="secondary inline-flex items-center gap-1" href={job.url} target="_blank" rel="noopener noreferrer">View posting <ExternalLink size={14} aria-hidden /></a>
              {tracked ? <Link className="secondary text-brand" href={"/dashboard/applications?application=" + tracked.id}>Tracked · {tracked.status}</Link> :
                <button className="secondary" type="button" onClick={() => capture(job)}>Capture application</button>}
              {!job.origin && (!tracked || tracked.status === "Saved") && <button className="primary" type="button" onClick={() => setApplyJob(job)}>Apply & track</button>}
            </div>
          </article>;
        })}
      </div>
      {jobs.length > limit && <button type="button" className="secondary" onClick={() => setLimit(current => current + 24)}>Show more jobs</button>}
    </section>
    </div></div>
    {applyJob && <ApplyFlow key={applyJob.id} job={applyJob} tracked={trackedJob(applyJob, records)} today={today} close={() => setApplyJob(null)} refresh={() => router.refresh()} />}
    {selected && <Editor key={selected.id} capture captureDraft={captureJob(selected)} records={records} today={today} demo={false}
      busy={saving} failure={saveError} close={() => { if (!locked.current) setSelected(null); }} save={save} />}
  </div>;
}
