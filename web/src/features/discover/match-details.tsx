import type { matchJob } from "./recommendations";

export function MatchDetails({ match }: { match: ReturnType<typeof matchJob> }) {
  const relevance = match.relevant ? (match.evidence ? "Profile match" : "Role match · limited skill evidence") :
    match.signals.includes("Preferred role") ? "Role matches, preferences differ" : "Not a profile match";
  return <section className="space-y-2 border-t border-line pt-3 text-sm" aria-label="Job match details">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className={"font-semibold rounded-md px-2 py-1 text-xs " + (match.relevant ? "bg-brand/10 text-brand" : "bg-paper text-muted")}>{relevance}</span>
      <span className="text-xs text-muted">{match.matched.length} matched {match.matched.length === 1 ? "skill" : "skills"} · {match.experience === "Unknown" ? "Experience unknown" : match.experience}</span>
    </div>
    {!!match.matched.length && <div className="flex flex-wrap gap-1.5">{match.matched.slice(0, 6).map(skill =>
      <span key={skill} className="rounded-md border border-line px-2 py-1 text-xs text-brand">{skill}</span>)}
      {match.matched.length > 6 && <span className="text-xs text-muted self-center">+{match.matched.length - 6} more</span>}
    </div>}
    <details className="text-xs">
      <summary className="cursor-pointer font-medium text-brand">Match breakdown</summary>
      <div className="mt-2 space-y-2">
        <p className="font-medium">{match.score === null ? "Insufficient description data" : match.score + "% recognized skill coverage"}</p>
        {match.score !== null && <progress className="w-full h-2 accent-brand" aria-label="Recognized skill coverage" value={match.score} max={100} />}
        <p className="text-muted">Matched recognized mentions, not hiring likelihood. Small samples are weak evidence.</p>
        {!!match.matched.length && <p className="wrap-anywhere"><span className="font-medium">Matched:</span> {match.matched.join(", ")}</p>}
        {!!match.unconfirmed.length && <p className="text-muted wrap-anywhere"><span className="font-medium">Not in confirmed skills:</span> {match.unconfirmed.join(", ")}</p>}
        {!!match.signals.length && <p className="text-muted">{match.signals.join(" · ")}</p>}
      </div>
    </details>
  </section>;
}
