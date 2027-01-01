import type { matchJob } from "./recommendations";

export function MatchDetails({ match }: { match: ReturnType<typeof matchJob> }) {
  return <section className="space-y-2 border-t border-line pt-3 text-sm" aria-label="Job match details">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="font-medium">{match.score === null ? "Not enough skill data" : match.score + "% skill coverage"}</p>
      <span className="text-xs text-muted">{match.experience === "Unknown" ? "Experience not specified" : match.experience + " · title signal"}</span>
    </div>
    {match.score !== null && <progress className="w-full h-2 accent-brand" aria-label="Recognized skill coverage" value={match.score} max={100} />}
    {!!match.matched.length && <p className="text-xs wrap-anywhere"><span className="font-medium text-brand">Matched:</span> {match.matched.join(", ")}</p>}
    {!!match.unconfirmed.length && <p className="text-xs text-muted wrap-anywhere"><span className="font-medium">Not in your confirmed skills:</span> {match.unconfirmed.join(", ")}</p>}
    {!!match.signals.length && <p className="text-xs text-muted">{match.signals.join(" · ")}</p>}
  </section>;
}
