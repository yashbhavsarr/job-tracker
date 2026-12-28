import { statuses, type ApplicationSummary, type Status } from "@/types/application";

export function StatusSelect({ item, move, disabled, id }: { id?: string; item: ApplicationSummary; disabled?: boolean; move: (item: ApplicationSummary, status: Status) => void }) {
  return (
    <select id={id} className="field status rounded-lg text-sm font-medium" aria-label={"Status for " + item.role + " at " + item.company}
      disabled={disabled} value={item.status} onChange={event => move(item, event.target.value as Status)}>
      {statuses.map(status => <option key={status}>{status}</option>)}
    </select>
  );
}

export function Search({ query, change }: { query: string; change: (query: string) => void }) {
  return <input type="search" aria-label="Search by company or role" placeholder="Search company or role"
    className="field" value={query} onChange={event => change(event.target.value)} />;
}
