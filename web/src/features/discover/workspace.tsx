"use client";

import { useMemo, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, ExternalLink, RefreshCw, Search, Trash2, BriefcaseBusiness, Bell, Building2, MapPin, SlidersHorizontal, Sparkles } from "lucide-react";
import { Editor } from "../applications/editor";
import type { CaptureDraft } from "../applications/quick-capture";
import { PlatformShortcuts } from "./platform-shortcuts";
import { ApplyFlow } from "./apply-flow";
import { AlertCentre } from "./alert-centre";
import { useAlertClock, useAlertStorage } from "./alert-storage";
import { mergeAlertScan, reviewAlerts, unreadAlerts, type IndexedAlertScan } from "./alerts";
import { ProfileEditor } from "./profile-editor";
import { searchJooble } from "@/server/jooble-actions";
import { joobleMaxPage, jooblePageSize, type JoobleQuery } from "./jooble-model";
import { MatchDetails } from "./match-details";
import { rankJobs, recommendationSearch, savedProfile, type Experience, type Profile } from "./recommendations";
import type { ResumeChoice } from "../resumes/model";
import { mutateApplication } from "@/server/application-actions";
import { discoverJobs } from "@/server/job-discovery-actions";
import type { ApplicationFields, ApplicationSummary } from "@/types/application";
import { boardFromLink, boardKey, boardPage, supportsAlerts, captureJob, catalogStorage, filterJobs, maxBoards, maxBookmarks, possibleDuplicateIds, trackedJob, type Feed, type Job } from "./model";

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
  const [profileSearch, setProfileSearch] = useState(false);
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
  const [keyword, setKeyword] = useState("");
  const [location, setLocation] = useState("");
  const [scope, setScope] = useState("all");
  const [searchedScope, setSearchedScope] = useState("all");
  const [joobleJobs, setJoobleJobs] = useState<Job[]>([]);
  const [alertJobs, setAlertJobs] = useState<Job[]>([]);
  const [joobleQuery, setJoobleQuery] = useState<JoobleQuery | null>(null);
  const [joobleTotal, setJoobleTotal] = useState(0);
  const [joobleError, setJoobleError] = useState("");
  const [searching, setSearching] = useState(false);
  const searchLocked = useRef(false);
  const [provider, setProvider] = useState("");
  const [limit, setLimit] = useState(24);
  const [loading, startRefresh] = useTransition();
  const [saving, startSave] = useTransition();
  const [selected, setSelected] = useState<CaptureDraft | null>(null);
  const [applyJob, setApplyJob] = useState<Job | null>(null);
  const [saveError, setSaveError] = useState("");
  const request = useRef("");
  const locked = useRef(false);
  const refreshLocked = useRef(false);
  const filtered = useMemo(() => filterJobs(searchedScope === "jooble" ? [] : feeds.filter(feed => prefs.boards.some(board => boardKey(board) === boardKey(feed.board))),
    filters, prefs.bookmarks, records, Math.max(now, refreshedAt), searchedScope === "boards" ? [] : joobleJobs)
    .filter(job => (!job.expiresAt || job.expiresAt > Math.max(now, refreshedAt)) && (!provider || (job.origin ?? job.board.split(":")[0]) === provider)),
    [feeds, prefs, filters, records, refreshedAt, now, joobleJobs, searchedScope, provider]);
  const rankedJobs = useMemo(() => {
    const ranked = rankJobs(filtered, profile, false, level);
    if (order === "recent" || !hasProfile) {
      const index = new Map(filtered.map((job, idx) => [job.id, idx]));
      ranked.sort((a, b) => (index.get(a.job.id) ?? 0) - (index.get(b.job.id) ?? 0));
    }
    return ranked;
  }, [filtered, profile, hasProfile, level, order]);
  const jobs = useMemo(() => recommendedOnly && hasProfile ? rankedJobs.filter(row => row.match.relevant) : rankedJobs,
    [rankedJobs, recommendedOnly, hasProfile]);
  const recommendedCount = rankedJobs.filter(row => row.match.relevant).length;
  const strongCount = rankedJobs.filter(row => row.match.tier === "strong").length;
  const profilePlan = recommendationSearch(profile, refreshable.length > 0, joobleEnabled);

  const duplicateIds = useMemo(() => possibleDuplicateIds(filtered), [filtered]);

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
  function refresh(useCache = false, checkAllAlerts = false) {
    const query = checkAllAlerts && alerts.state.preferences.enabled ? profilePlan.jooble : null;
    if (refreshLocked.current || loading || (checkAllAlerts && searchLocked.current) || (!refreshable.length && !query)) return;
    refreshLocked.current = true;
    setError(""); setNotice("");
    const requested = refreshable;
    startRefresh(async () => {
      try {
        const [boardResult, indexedResult] = await Promise.allSettled([
          requested.length ? discoverJobs(requested, useCache) : Promise.resolve({ feeds: [] } as { feeds: Feed[]; error?: string }),
          query ? searchJooble(query) : Promise.resolve(null),
        ]);
        const result = boardResult.status === "fulfilled" ? boardResult.value : { feeds: [], error: "Could not refresh employer boards. Try again later." };
        if (result.error) setError(result.error);
        else if (requested.length) { setFeeds(result.feeds); setRefreshedAt(Date.now()); setLimit(24); }
        const index = indexedResult.status === "fulfilled" ? indexedResult.value : null;
        let indexed: IndexedAlertScan | undefined;
        if (query) {
          indexed = index?.ok ? { jobs: index.jobs, failed: false, limited: index.total > jooblePageSize } : { jobs: [], failed: true, limited: false };
          setAlertJobs(indexed.jobs);
          if (indexed.failed) setError(current => [current, "Jooble: " + (index && !index.ok ? index.error : "Search unavailable. Try again later.")].filter(Boolean).join(" "));
        }
        await alerts.update(current => {
          if (!current.preferences.enabled) return current;
          const catalog = catalogStorage(localStorage.getItem(storageKey) ?? "{}");
          const active = requested.filter(supportsAlerts).filter(board => catalog.boards.some(item => boardKey(item) === boardKey(board)));
          const latestProfile = savedProfile(localStorage.getItem(profileKey) ?? "{}");
          // A profile edited in another tab must not treat the old Jooble query as current.
          const latestQuery = recommendationSearch(latestProfile, false, joobleEnabled).jooble;
          const checkedIndex = query && JSON.stringify(query) !== JSON.stringify(latestQuery) ? { jobs: [], failed: true, limited: false } : indexed;
          return mergeAlertScan(current, result.feeds, active, latestProfile, records, Date.now(), !!result.error, checkedIndex);
        });
      } finally { refreshLocked.current = false; }
    });
  }
  async function loadJooble(query: JoobleQuery, append = false) {
    if (searchLocked.current) return;
    searchLocked.current = true; setSearching(true); setJoobleError("");
    if (!append) { setJoobleJobs([]); setJoobleTotal(0); setJoobleQuery(null); }
    try {
      const result = await searchJooble(query);
      if (!result.ok) { setJoobleError(result.error); return; }
      setJoobleJobs(current => append ? [...current, ...result.jobs] : result.jobs);
      setJoobleQuery(query); setJoobleTotal(result.total);
    } catch { setJoobleError("India search could not be completed. Try again."); }
    finally { searchLocked.current = false; setSearching(false); }
  }
  function submitSearch(event: FormEvent) {
    event.preventDefault();
    if (searching || loading || searchLocked.current) return;
    setFilters(current => ({ ...current, query: keyword.trim(), location: location.trim() }));
    setSearchedScope(scope); setProvider(""); setLimit(24); setRecommendedOnly(false); setProfileSearch(false);
    setJoobleJobs([]); setJoobleQuery(null); setJoobleTotal(0); setJoobleError("");
    if (scope !== "jooble" && refreshable.length) refresh(!alerts.state.preferences.enabled);
    if (scope !== "boards" && joobleEnabled && keyword.trim()) {
      void loadJooble({ keywords: keyword.trim(), location: location.trim() || "India", page: 1 });
    }
  }
  function findRecommended() {
    if (loading || searching || refreshLocked.current || searchLocked.current || (!profilePlan.boards && !profilePlan.jooble)) return;
    setKeyword(profile.role); setLocation(profile.location);
    // Do not impose literal keywords on board results: the profile matcher
    // recognizes aliases and trainee roles across all fetched providers.
    setFilters({ ...defaultFilters, hideTracked: true }); setLevel(""); setOrder("match");
    setScope("all"); setSearchedScope("all"); setProvider(""); setLimit(24);
    setRecommendedOnly(true); setProfileSearch(true);
    setError(""); setJoobleError(""); setJoobleJobs([]); setJoobleQuery(null); setJoobleTotal(0);
    if (profilePlan.boards) refresh(!alerts.state.preferences.enabled);
    if (profilePlan.jooble) void loadJooble(profilePlan.jooble);
  }
  function resetSearch() {
    setProfileSearch(false);
    setKeyword(""); setLocation(""); setFilters(defaultFilters); setProvider("");
    setLevel(""); setRecommendedOnly(false); setLimit(24);
    setJoobleJobs([]); setJoobleQuery(null); setJoobleTotal(0); setJoobleError("");
    setScope("all"); setSearchedScope("all");
  }
  function bookmark(job: Job) {
    const active = prefs.bookmarks.includes(job.id);
    if (!active && prefs.bookmarks.length >= maxBookmarks) return setError("Bookmark limit reached. Remove a bookmark first.");
    persist({ ...prefs, bookmarks: active ? prefs.bookmarks.filter(id => id !== job.id) : [...prefs.bookmarks, job.id] });
  }
  function beginCapture(draft: CaptureDraft) {
    request.current = crypto.randomUUID();
    setSaveError(""); setNotice(""); setSelected(draft);
  }
  function capture(job: Job) {
    beginCapture(captureJob(job));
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
      {activeSection !== "job-results" && <button className="primary inline-flex items-center gap-2" type="button" onClick={() => refresh()} disabled={loading || !refreshable.length}>
        <RefreshCw size={16} aria-hidden className={loading ? "animate-spin" : ""} />{loading ? "Refreshing…" : "Refresh jobs"}
      </button>}
    </header>
    <nav aria-label="Discover sections" className="discover-nav grid grid-cols-4 sm:flex sm:flex-wrap gap-1 rounded-xl border border-line bg-panel p-1.5">
      {sections.map(({id, label, icon: Icon}) => <a key={id} href={"#" + id}
        aria-label={label} aria-current={activeSection === id ? "location" : undefined}
        className={"flex min-w-0 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors " +
          (activeSection === id ? "bg-brand text-panel" : "text-muted hover:bg-paper hover:text-ink")}>
        <Icon size={16} className="shrink-0" aria-hidden />
        <span className="hidden sm:inline">{label}</span>
        <span className="sm:hidden">{{ "job-results": "Results", "recommendation-profile": "Profile", "employer-boards": "Boards", "job-alerts": "Alerts" }[id]}</span>
        {id === "job-alerts" && unread > 0 && <span aria-hidden className="rounded-full bg-lime px-1.5 text-xs font-semibold text-[#173b31]">{unread}</span>}
      </a>)}
    </nav>
    {error && <p role="alert" className="rounded-lg border border-line bg-panel p-3 text-sm">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-line bg-panel p-3 text-sm">{notice} <Link href="/dashboard/applications" className="text-brand underline">Open applications</Link></p>}
    <div hidden={activeSection !== "job-alerts"}>
      <AlertCentre state={alerts.state} error={alerts.error} update={alerts.update} profile={profile} boards={alertBoards}
        feeds={feeds} indexedJobs={alertJobs} joobleAvailable={!!profilePlan.jooble} records={records} loading={loading || searching} refresh={() => refresh(false, true)} apply={setApplyJob} capture={capture} />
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
              {feed?.fetchedAt && <p className="text-xs text-muted">{feed.cached ? "Cached · retrieved " : "Retrieved "}{new Date(feed.fetchedAt).toLocaleString()}</p>}</div>
            {boardPage(board) && <a className="secondary shrink-0" href={boardPage(board)!} target="_blank" rel="noopener noreferrer">Open board <ExternalLink size={14} className="inline" aria-hidden /></a>}
            <button className="secondary p-2" type="button" disabled={loading} aria-label={"Remove board " + board.name} onClick={() => removeBoard(boardKey(board))}><Trash2 size={16} aria-hidden /></button>
          </li>;
        })}
      </ul>}
      <p className="text-xs text-muted">Board selections and bookmarks stay in this browser for your account. Greenhouse and Lever load up to 100 postings; Himalayas loads the first 20 India-filtered remote jobs. Ashby is link-only: open a posting and use the browser capture extension or copy its link into Applications. Alerts include connected fetchable boards; Check for alerts also searches configured Jooble using your saved role and location.</p>
    </section>
    </div>
    <div id="job-results" hidden={activeSection !== "job-results"} className="scroll-mt-4">
    <div className="space-y-4">
    <section aria-label="Search jobs" className="rounded-xl border border-line bg-panel p-4 sm:p-5 space-y-4">
      <form onSubmit={submitSearch} className="space-y-3">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-end">
          <label className="min-w-0 text-sm">Job keyword<div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden /><input className="field pl-9" type="search" value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="Salesforce Developer" maxLength={120} disabled={loading || searching} /></div></label>
          <label className="min-w-0 text-sm">Location<input className="field" value={location} onChange={e => setLocation(e.target.value)} placeholder="Ahmedabad, India" maxLength={120} disabled={loading || searching} /></label>
          <button type="submit" className="primary inline-flex items-center justify-center gap-2" disabled={loading || searching || (scope === "jooble" ? !joobleEnabled || !keyword.trim() : !refreshable.length && (!joobleEnabled || !keyword.trim() || scope === "boards"))}><Search size={16} aria-hidden />{loading || searching ? "Searching…" : "Search jobs"}</button>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm flex-1 min-w-40">Search sources<select className="field" value={scope} onChange={e => setScope(e.target.value)} disabled={loading || searching}><option value="all">All available sources</option><option value="boards">Connected employer boards</option><option value="jooble" disabled={!joobleEnabled}>India-wide search (Jooble)</option></select></label>
          {hasProfile && <button type="button" className="secondary" disabled={loading || searching} onClick={() => { setKeyword(profile.role); setLocation(profile.location); }}>Use my preferences</button>}
          {hasProfile && <button type="button" className="secondary inline-flex items-center gap-2" disabled={loading || searching || (!profilePlan.boards && !profilePlan.jooble)} onClick={findRecommended}><Sparkles size={16} aria-hidden /> Find recommended jobs</button>}
        </div>
        <p className="text-xs text-muted">India-wide results use Jooble when a keyword is entered. {joobleEnabled ? "Leave location empty for India-wide search." : "India search is not configured."} <a href="#employer-boards" className="text-brand underline">Manage sources</a></p>
      </form>
      {profileSearch && <p role="status" className="text-xs text-brand">Profile-ranked results · {filters.hideTracked ? "Tracked jobs hidden. " : ""}Employer boards matched locally.{joobleQuery && " Jooble query: " + joobleQuery.keywords + " · " + joobleQuery.location + "."}</p>}
      <PlatformShortcuts keyword={keyword} location={location} capture={() => beginCapture({})} />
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
        <label className="text-sm">Result source<select className="field" value={provider} onChange={e => { setProvider(e.target.value); setLimit(24); }}><option value="">All sources</option>{["Greenhouse","Lever","Lever EU","Himalayas","Jooble"].map(source => <option key={source}>{source}</option>)}</select></label>
        <label className="text-sm">Experience level (title and explicit minimum)<select className="field" value={level} onChange={e => { setLevel(e.target.value as Experience); setLimit(24); }}><option value="">Any level</option><option value="Entry">Entry / intern / trainee</option><option>Mid</option><option>Senior</option><option>Unknown</option></select></label>
        <label className="text-sm">Sort jobs<select className="field" value={order} onChange={e => { setOrder(e.target.value); setLimit(24); }}><option value="match">Best profile match</option><option value="recent">Most recent activity</option></select></label>
      </div>
      </details>
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <button type="button" className={!(recommendedOnly && hasProfile) ? "primary" : "secondary"} aria-pressed={!(recommendedOnly && hasProfile)} onClick={() => { setRecommendedOnly(false); setLimit(24); }}>All jobs</button>
        <button type="button" className={recommendedOnly && hasProfile ? "primary" : "secondary"} disabled={!hasProfile} aria-pressed={recommendedOnly && hasProfile} onClick={() => { setRecommendedOnly(true); setLimit(24); }}>Recommended</button>
        <button className="ml-auto text-brand underline text-sm" type="button" onClick={() => { setFilters(current => ({...defaultFilters, query: current.query, location: current.location})); setProvider(""); setRecommendedOnly(false); setLevel(""); setLimit(24); }}>Clear filters</button>
      </div>
    </section>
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
    {hasProfile && rankedJobs.length > 0 && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-line py-3 text-sm" aria-label="Recommendation summary">
      <span><strong>{recommendedCount}</strong> recommended</span>
      <span className="text-brand"><strong>{strongCount}</strong> strong profile matches</span>
      <span className="text-muted"><strong>{recommendedCount - strongCount}</strong> need review</span>
    </div>}
    {joobleError && <p role="alert" className="rounded-lg border border-line bg-panel p-3 text-sm">Jooble: {joobleError}</p>}
    {feeds.filter(feed => feed.error).map(feed => <p key={boardKey(feed.board)} role="status" className="text-sm text-muted">{feed.board.name}: {feed.error}</p>)}
    <section aria-label="Discovered jobs" aria-busy={loading || searching} className="scroll-mt-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 aria-live="polite" className="text-lg font-semibold">{jobs.length} matching jobs</h2><p className="text-xs text-muted">{recommendedOnly && hasProfile ? filtered.length + " searched · " : ""}{order === "match" && hasProfile ? "Best profile match" : "Recent activity"}</p></div>
      {!jobs.length && <div className="rounded-xl border border-line bg-panel py-12 px-5 text-center"><BriefcaseBusiness className="mx-auto mb-3 text-muted" size={30} aria-hidden />
        <p className="font-medium">{loading || searching ? "Searching available sources…" : !feeds.length && !joobleQuery ? "Find your next opportunity" : recommendedOnly && hasProfile ? "No recommended jobs in loaded results" : "No matching jobs"}</p>
        <p className="mt-1 text-sm text-muted">{!feeds.length && !joobleQuery ? "Enter a job keyword and location, then select Search jobs." : "Try broader keywords, another location or clear result filters."}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2"><button className="secondary" type="button" disabled={searching || loading} onClick={resetSearch}>Reset search</button>{recommendedOnly && hasProfile && rankedJobs.length > 0 && <button type="button" className="primary" onClick={() => { setRecommendedOnly(false); setLimit(24); }}>Show all loaded jobs</button>}<a href="#employer-boards" className="secondary">Manage sources</a></div></div>}
      <div className="grid gap-3">
        {jobs.slice(0, limit).map(({job, match}) => {
          const tracked = trackedJob(job, records);
          const marked = prefs.bookmarks.includes(job.id);
          return <article key={job.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-panel p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-3">
                <div aria-hidden className="metric-icon flex size-11 shrink-0 items-center justify-center rounded-lg"><Building2 size={22} /></div>
                <div className="min-w-0"><h3 className="text-lg font-semibold wrap-anywhere">{job.role}</h3>
                <p className="text-sm text-muted wrap-anywhere">{job.company} · {job.origin ?? job.board.split(":")[0]}</p></div>
              </div>
              <button className="secondary p-2 shrink-0" type="button" aria-label={(marked ? "Remove bookmark " : "Bookmark ") + job.role} aria-pressed={marked} onClick={() => bookmark(job)}><Bookmark size={17} fill={marked ? "currentColor" : "none"} aria-hidden /></button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-muted"><span className="inline-flex items-center gap-1 rounded-lg bg-paper px-2 py-1 wrap-anywhere"><MapPin size={14} aria-hidden className="shrink-0" />{job.location || "Location not supplied"}</span><span className="rounded-lg bg-paper px-2 py-1">{job.mode ?? "Work mode unknown"}</span>
              {job.date && <span className="rounded-lg bg-paper px-2 py-1">{job.dateKind} {job.date.slice(0,10)}</span>}</div>
            {duplicateIds.has(job.id) && <p className="text-xs text-muted">Possible duplicate across sources · compare the original postings.</p>}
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
      {joobleQuery && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-panel p-3 text-sm"><span className="text-muted">Jooble · page {joobleQuery.page} · provider reports {joobleTotal.toLocaleString("en-IN")} listings</span><button type="button" className="secondary" disabled={searching || loading || joobleQuery.page >= joobleMaxPage || joobleQuery.page * jooblePageSize >= joobleTotal} onClick={() => void loadJooble({ ...joobleQuery, page: joobleQuery.page + 1 }, true)}>Load more India jobs</button></div>}
      {jobs.length > limit && <button type="button" className="secondary" onClick={() => setLimit(current => current + 24)}>Show more jobs</button>}
    </section>
    </div></div>
    {applyJob && <ApplyFlow key={applyJob.id} job={applyJob} tracked={trackedJob(applyJob, records)} today={today} close={() => setApplyJob(null)} refresh={() => router.refresh()} />}
    {selected && <Editor key={selected.url ?? "external-capture"} capture captureDraft={selected} records={records} today={today} demo={false}
      busy={saving} failure={saveError} close={() => { if (!locked.current) setSelected(null); }} save={save} />}
  </div>;
}
