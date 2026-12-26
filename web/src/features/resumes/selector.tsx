import { useState } from "react";
import type { ResumeChoice } from "./model";

export function ResumeSelector({ choices, selected, change }: {
  choices: ResumeChoice[] | null | undefined;
  selected: string;
  change: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const options = choices?.filter(item => item.id === selected || (item.name + " v" + item.version).toLowerCase().includes(term));
  return (
    <div className="min-w-0 space-y-2 sm:col-span-2">
      <label>Résumé (optional)
        <input className="field" type="search" aria-label="Search résumé versions" placeholder="Search by name or version"
          disabled={!choices?.length} value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <select className="field" aria-label="Résumé version" value={selected} disabled={!choices}
        onChange={event => change(event.target.value)}>
        <option value="">No résumé</option>
        {selected && !options?.some(item => item.id === selected) && <option value={selected}>Current résumé</option>}
        {options?.map(item => (
          <option key={item.id} value={item.id}>{item.name} · v{item.version}{item.isDefault ? " · Default" : ""}</option>
        ))}
      </select>
      {choices === undefined && <p role="status" className="text-muted">Loading résumés…</p>}
      {choices === null && <p role="alert" className="text-muted">Could not load versions. Saving keeps the existing link.</p>}
      {choices?.length === 0 && <p className="text-muted">Upload a résumé in the library to link it here.</p>}
      {term && options?.length === 0 && <p role="status" className="text-muted">No matching versions.</p>}
    </div>
  );
}
