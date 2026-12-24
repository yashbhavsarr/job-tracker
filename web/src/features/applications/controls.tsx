import { statuses, type Application, type Status } from "@/types/application";

export function StatusSelect({ item, move }: { item: Application; move: (item: Application, status: Status) => void }) {
  return (
    <select className="field rounded-full text-sm font-medium" aria-label={"Status for " + item.role + " at " + item.company}
      value={item.status} onChange={event => move(item, event.target.value as Status)}>
      {statuses.map(status => <option key={status}>{status}</option>)}
    </select>
  );
}

export function Search({ query, change }: { query: string; change: (query: string) => void }) {
  return <input type="search" aria-label="Search by company or role" placeholder="Search company or role"
    className="field" value={query} onChange={event => change(event.target.value)} />;
}

export function matches(item: Application, query: string) {
  const term = query.trim().toLowerCase();
  return [item.company, item.role].some(value => value.toLowerCase().includes(term));
}
