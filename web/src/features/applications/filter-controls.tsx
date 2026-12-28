import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { modes, sources, statuses } from "@/types/application";
import { defaults } from "./filters";

type Filters = typeof defaults;
type Props = {
  filters: Filters;
  locations: string[];
  demo: boolean;
  apply: (filters: Filters) => void;
};

export function FilterFields({ filters, locations, demo, apply }: Props) {
  function dropdown(key: "status" | "location" | "mode" | "source" | "currency", label: string, options: readonly string[]) {
    const value = filters[key];
    return (
      <select className="field" aria-label={label} value={value}
        onChange={event => apply({ ...filters, [key]: event.target.value })}>
        <option value="">All {key === "currency" ? "currencies" : key === "status" ? "statuses" : label.toLowerCase() + "s"}</option>
        {value && !options.includes(value) && <option>{value}</option>}
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
    );
  }

  return (
    <>
      {dropdown("status", "Status", statuses)}
      {dropdown("location", "Location", locations)}
      {dropdown("mode", "Work mode", modes)}
      {!demo && dropdown("source", "Source", [...sources, "Unknown"])}
      {!demo && (
        <div className="contents">
          {dropdown("currency", "Currency", ["INR", "USD"])}
          <label className="text-xs text-muted">Applied from
            <input type="date" className="field" value={filters.from} max={filters.to || undefined}
              onChange={event => apply({ ...filters, from: event.target.value })} />
          </label>
          <label className="text-xs text-muted">Applied through
            <input type="date" className="field" value={filters.to} min={filters.from || undefined}
              onChange={event => apply({ ...filters, to: event.target.value })} />
          </label>
        </div>
      )}
    </>
  );
}

export function MobileFilters({ filters, locations, demo, apply }: Props) {
  const [draft, setDraft] = useState<Filters | null>(null);
  const count = [filters.status, filters.location, filters.mode, filters.source, filters.currency, filters.from, filters.to].filter(Boolean).length;

  function finish(values: Filters) {
    apply(values);
    setDraft(null);
  }

  return (
    <div className="lg:hidden">
      <button className="secondary min-h-11 whitespace-nowrap text-sm" aria-haspopup="dialog"
        aria-label={`Filters, ${count} active`} onClick={() => setDraft(filters)}>
        Filters ({count})
      </button>
      {draft && (
        <Dialog title="Filters" close={() => setDraft(null)}>
          <form className="grid grid-cols-1 gap-3" onSubmit={event => { event.preventDefault(); finish(draft); }}>
            <FilterFields filters={draft} locations={locations} demo={demo} apply={setDraft} />
            <div className="mt-2 flex flex-wrap justify-end gap-3 text-sm">
              <button type="button" className="secondary min-h-11" onClick={() => finish(defaults)}>Clear filters</button>
              <button type="submit" className="primary min-h-11">Apply</button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
