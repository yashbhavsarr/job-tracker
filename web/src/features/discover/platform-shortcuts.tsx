import { ExternalLink, ClipboardPlus } from "lucide-react";
import { platformSearches } from "./platform-search";

const names = ["LinkedIn", "Google Jobs", "Indeed", "Naukri"] as const;

export function PlatformShortcuts({ keyword, location, capture }: { keyword: string; location: string; capture: () => void }) {
  const searches = platformSearches(keyword, location);
  return <section aria-label="Search other job platforms" className="border-t border-line pt-4 space-y-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 className="text-sm font-semibold">Search other platforms</h3>
        <p className="mt-1 text-xs text-muted">{searches.length
          ? "Opens your entered keyword and location in a new tab (India if blank). Results stay on the external site."
          : "Enter a job keyword above to search these platforms."}</p>
      </div>
      <button type="button" className="secondary inline-flex items-center gap-2" onClick={capture}>
        <ClipboardPlus size={16} aria-hidden /> Capture a posting
      </button>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {names.map(name => {
        const search = searches.find(item => item.name === name);
        return search ? <a key={name} href={search.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
          aria-label={"Search " + name + " (opens in a new tab)"}
          className="secondary flex min-w-0 items-center justify-between gap-2 text-sm">{name}<ExternalLink size={14} className="shrink-0" aria-hidden /></a> :
          <button key={name} type="button" disabled className="secondary flex min-w-0 items-center justify-between gap-2 text-sm">{name}<ExternalLink size={14} className="shrink-0" aria-hidden /></button>;
      })}
    </div>
    <p className="text-xs text-muted">Found a job? Paste the individual posting link or use the <a href="https://github.com/yashbhavsarr/job-tracker/tree/main/extension" target="_blank" rel="noopener noreferrer" className="text-brand underline">free browser capture extension</a>. Nothing is imported or marked applied automatically.</p>
  </section>;
}
