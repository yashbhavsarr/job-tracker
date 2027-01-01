"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { FileText, Sparkles } from "lucide-react";
import type { ResumeChoice } from "../resumes/model";
import { resumeExtractionLink } from "@/server/resume-actions";
import { maxSkills, parseProfile, skillList, type Profile } from "./recommendations";

export function ProfileEditor({ profile, choices, persist, clear }: {
  profile: Profile; choices: ResumeChoice[] | null;
  persist: (value: Profile) => boolean; clear: () => boolean;
}) {
  const [skills, setSkills] = useState(profile.skills.join(", "));
  const [role, setRole] = useState(profile.role);
  const [location, setLocation] = useState(profile.location);
  const [mode, setMode] = useState<Profile["mode"]>(profile.mode);
  const [experience, setExperience] = useState<Profile["experience"]>(profile.experience);
  const [resume, setResume] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function extract() {
    if (!resume || !consent || loading) return;
    setLoading(true); setError(""); setNotice("");
    try {
      const authorized = await resumeExtractionLink(resume);
      if (!authorized.url) { setError(authorized.error ?? "Résumé unavailable."); return; }
      const { skillsFromResume } = await import("./resume-extraction");
      const result = await skillsFromResume(authorized.url);
      if (!result.hasText || !result.skills.length) {
        setNotice("No recognized skills found. Scanned or protected PDFs may require manual entry.");
        return;
      }
      setSkills(current => skillList([...skillList(current), ...result.skills]).join(", "));
      setNotice(result.skills.length + " suggested skills extracted" + (result.limited ? " from the first 10 pages or text limit" : "") +
        ". Review and edit the list, then save your profile.");
    } catch { setError("Could not extract text safely. The PDF may be scanned, protected, or unsupported. Enter your skills manually."); }
    finally { setLoading(false); setConsent(false); }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    persist(parseProfile({ skills, role, location, mode, experience }));
  }
  function remove() {
    if (!clear()) return;
    setSkills(""); setRole(""); setLocation(""); setMode(""); setExperience(""); setResume(""); setConsent(false); setNotice(""); setError("");
  }
  return <section id="recommendation-profile" className="scroll-mt-4 space-y-4" aria-label="Recommendation profile">
    <div className="flex items-center gap-3">
      <div className="metric-icon rounded-lg p-2.5"><Sparkles size={20} aria-hidden /></div>
      <div><h2 className="text-lg font-semibold">Recommendation profile</h2>
        <p className="text-sm text-muted">Set your target role and confirmed skills.</p></div>
    </div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start">
    <div className="min-w-0 rounded-xl border border-line bg-panel p-4 sm:p-5 space-y-3 xl:order-2">
      <div className="flex items-center gap-2"><FileText size={16} aria-hidden /><h3 className="font-semibold">Extract suggestions from a résumé</h3></div>
      <label className="block text-sm">Résumé version<select className="field" value={resume} disabled={loading || !choices?.length} onChange={e => { setResume(e.target.value); setConsent(false); }}>
        <option value="">Choose a résumé</option>
        {choices?.map(choice => <option key={choice.id} value={choice.id}>{choice.name} · v{choice.version}</option>)}
      </select></label>
      {!choices?.length && <p className="text-sm text-muted">No available versions. <Link href="/dashboard/resumes" className="text-brand underline">Open résumé library</Link> or enter skills below.</p>}
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} disabled={loading || !resume} onChange={e => setConsent(e.target.checked)} />
        <span>I agree to read this PDF in my browser for skill suggestions. Its text will not be stored or sent to an AI service.</span></label>
      <button className="secondary" type="button" disabled={loading || !resume || !consent} onClick={extract}>{loading ? "Extracting…" : "Extract suggested skills"}</button>
      {error && <p role="alert" className="text-sm">{error}</p>}
      {notice && <p role="status" className="text-sm text-muted">{notice}</p>}
    </div>
    <form onSubmit={submit} className="min-w-0 rounded-xl border border-line bg-panel p-4 sm:p-5 space-y-4 xl:order-1">
      <h3 className="font-semibold">Job preferences</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Preferred role<input className="field" maxLength={120} value={role} onChange={e => setRole(e.target.value)} placeholder="Salesforce Developer" /></label>
        <label className="text-sm">Preferred location<input className="field" maxLength={120} value={location} onChange={e => setLocation(e.target.value)} placeholder="Ahmedabad" /></label>
        <label className="text-sm">Preferred work mode<select className="field" value={mode} onChange={e => setMode(e.target.value as Profile["mode"])}><option value="">Any</option><option>Remote</option><option>Hybrid</option><option>On-site</option></select></label>
        <label className="text-sm">Preferred experience<select className="field" value={experience} onChange={e => setExperience(e.target.value as Profile["experience"])}><option value="">Any</option><option value="Entry">Entry / intern / trainee</option><option>Mid</option><option>Senior</option><option>Unknown</option></select></label>
      </div>
      <div className="border-t border-line pt-4">
        <h3 className="font-semibold mb-3">Your skills</h3>
      <label className="block text-sm">Confirmed skills (comma-separated)<textarea className="field" rows={3} maxLength={4000} value={skills} disabled={loading} onChange={e => setSkills(e.target.value)} placeholder="Apex, LWC, SOQL, Flow Builder, JavaScript" /></label>
      <p className="text-xs text-muted mt-2">{skillList(skills).length}/{maxSkills} skills · Review suggestions before saving.</p>
      {!!skillList(skills).length && <div className="mt-3 flex flex-wrap gap-1.5">{skillList(skills).map(skill => <span key={skill} className="rounded-md bg-paper px-2 py-1 text-xs font-medium text-brand">{skill}</span>)}</div>}
      </div>
      <p className="text-xs text-muted">Preferences and confirmed skills are saved only in this browser. Matching does not predict hiring likelihood.</p>
      <div className="flex flex-wrap gap-2"><button type="submit" className="primary" disabled={loading}>Save recommendation profile</button>
        <button type="button" className="secondary" onClick={remove} disabled={loading}>Clear profile</button></div>
    </form>
    </div>
  </section>;
}
