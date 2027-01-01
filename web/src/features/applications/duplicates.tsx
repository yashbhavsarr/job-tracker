import type { ApplicationSummary } from "@/types/application";

export function DuplicateNotice({ matches, confirmed, confirm }: {
  matches: { record: ApplicationSummary; blocked: boolean; reason: string }[];
  confirmed: boolean;
  confirm: (value: boolean) => void;
}) {
  const blocked = matches.some(match => match.blocked);
  if (!matches.length) return null;
  return (
    <section className="rounded-xl border border-line bg-paper p-3 sm:col-span-2" aria-label="Potential duplicate applications">
      <p className="font-semibold">{blocked ? "This posting is already tracked." : "Possible duplicate application"}</p>
      <p className="mt-1 text-muted">{blocked
        ? "Open the existing application to update its status, or enter a different job posting."
        : "Check these records before creating or changing a separate application."}</p>
      <ul className="mt-2 divide-y divide-line">
        {matches.slice(0, 5).map(({ record, reason }) => <li key={record.id} className="py-2 wrap-anywhere">
          <a className="text-brand underline" href={"/dashboard/applications?application=" + encodeURIComponent(record.id)}
            target="_blank" rel="noopener noreferrer">{record.role} · {record.company}</a>
          <p className="text-muted">{reason} · {record.status} · {record.date}</p>
        </li>)}
      </ul>
      {matches.length > 5 && <p className="text-muted">And {matches.length - 5} more matches.</p>}
      {!blocked && <label className="mt-2 flex items-center gap-2">
        <input type="checkbox" checked={confirmed} onChange={event => confirm(event.target.checked)} />
        This is a separate application
      </label>}
    </section>
  );
}
