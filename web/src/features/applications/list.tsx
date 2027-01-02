import { LayoutTemplate, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { readableDay } from "./salary";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { PageHeader, Panel } from "@/components/workspace";
import type { ApplicationSummary, Status } from "@/types/application";
import { applicationPage } from "./filtering";
import { Search, StatusSelect } from "./controls";
import { FilterFields, MobileFilters } from "./filter-controls";
import { colors } from "./status-colors";
import { columns, defaults, useApplicationFilters, type Column } from "./filters";

export function ApplicationList({ records, busy, demo, move, open, add, company, quickCapture, templates }: {
  company?: string;
  records: ApplicationSummary[];
  busy: boolean;
  demo: boolean;
  move: (item: ApplicationSummary, status: Status) => void;
  open: (item: ApplicationSummary, action: "detail" | "edit" | "delete") => void;
  add: () => void;
  templates?: () => void;
  quickCapture?: () => void;
}) {
  const { filters, setFilters, sort, setSort, descending, setDescending, page, setPage } = useApplicationFilters();
  const locations = useMemo(() => [...new Set(records.map(item => item.location).filter(Boolean))].sort(), [records]);
  const { count, pages, current, items } = useMemo(
    () => applicationPage(company ? records.filter(item => item.company === company) : records, filters, sort, descending, page),
    [company, records, filters, sort, descending, page],
  );

  useEffect(() => {
    if (page !== current) setPage(current);
  }, [current, page, setPage]);

  function apply(values: typeof defaults) {
    setFilters(values);
    setPage(1);
  }

  const filterProps = { filters, locations, demo, apply };

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <PageHeader title="Applications" description={demo ? "Demo workspace · Changes last until refresh." : "Track your roles and application dates."} />
        <div className="application-actions mb-4 flex flex-wrap items-center gap-2">
          {!demo && templates && <button className="secondary inline-flex items-center gap-2" aria-label="Templates" title="Templates" disabled={busy} onClick={templates}>
            <LayoutTemplate size={17} aria-hidden /><span className="hidden sm:inline">Templates</span>
          </button>}
          {!demo && quickCapture && <button className="secondary" disabled={busy} onClick={quickCapture}>Quick import</button>}
          <button className="primary" disabled={busy} onClick={add}>Add application</button>
        </div>
      </div>
      {company && <Link className="mb-4 block text-brand underline wrap-anywhere" href="/dashboard/applications">{company} · Show all companies</Link>}
      <Panel>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 border-b border-line pb-3 text-sm lg:grid-cols-3 xl:grid-cols-4">
          <Search query={filters.query} change={query => apply({ ...filters, query })} />
          <MobileFilters {...filterProps} />
          <div className="hidden lg:contents"><FilterFields {...filterProps} /></div>
        </div>
        <div className="mt-3 flex items-center gap-2 text-sm lg:hidden">
          <label htmlFor="application-sort" className="shrink-0">Sort by</label>
          <select id="application-sort" className="field" value={sort} onChange={event => {
            setSort(event.target.value as Column);
            setPage(1);
          }}>
            {Object.entries(columns).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <button className="secondary size-11 shrink-0 p-0" aria-label={descending ? "Sort ascending" : "Sort descending"}
            onClick={() => { setDescending(!descending); setPage(1); }}>
            <span aria-hidden>{descending ? "↓" : "↑"}</span>
          </button>
        </div>
        <div className="my-2 flex items-center justify-between text-xs font-medium text-muted">
          <span role="status">{count} of {records.length} applications</span>
          <button className="hidden text-brand underline lg:block" onClick={() => apply(defaults)}>Clear filters</button>
        </div>
        {count === 0 ? (
          <p className="my-2 rounded-lg border border-dashed border-line bg-paper p-7 text-center text-sm text-muted">
            {records.length ? "No matching applications. Try clearing filters."
              : demo ? "No applications yet. Add a sample role to get started."
              : "No applications yet. Add your first role to get started."}
          </p>
        ) : (
          <>
            <div className="space-y-3 lg:hidden">
              {items.map(item => (
                <article key={item.id} className="rounded-xl border border-line p-3 text-sm wrap-anywhere">
                  <div className="flex items-center gap-3">
                    <span aria-hidden className="metric-icon grid size-10 shrink-0 place-items-center rounded-xl font-semibold">
                      {Array.from(item.company.trim())[0]?.toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold">{item.role}</h2>
                      <p className="text-brand">{item.company}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-muted">{item.location || "—"} · {item.mode}</p>
                  <p className="mb-3 text-xs text-muted">{item.status === "Saved" ? "Saved" : "Applied"} · {readableDay(item.date)}</p>
                  <StatusSelect item={item} disabled={busy} move={move} />
                  <div className="mt-3 grid grid-cols-3 gap-1 border-t border-line pt-1 text-brand">
                    {(["detail", "edit", "delete"] as const).map(action => {
                      const label = action === "detail" ? "View" : action === "edit" ? "Edit" : "Delete";
                      return (
                        <button key={action} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg text-xs font-semibold hover:bg-paper" disabled={busy}
                          aria-label={label + " " + item.role + " at " + item.company} onClick={() => open(item, action)}>
                          {action === "edit" && <Pencil size={13} aria-hidden />}
                          {action === "delete" && <Trash2 size={13} aria-hidden />}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
            <div role="region" aria-label="Applications table" tabIndex={0} className="hidden overflow-x-auto lg:block">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col /><col /><col className="w-30" /><col /><col className="w-38" /><col className="w-16" />
                </colgroup>
                <thead className="bg-paper">
                  <tr>
                    {(Object.keys(columns) as Column[]).map(key => (
                      <th key={key} aria-sort={sort === key ? descending ? "descending" : "ascending" : undefined}>
                        <button className="px-2 py-3" onClick={() => {
                          setDescending(sort === key ? !descending : false);
                          setSort(key);
                          setPage(1);
                        }}>{columns[key]} {sort === key && (descending ? "↓" : "↑")}</button>
                      </th>
                    ))}
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map(item => (
                    <tr key={item.id}>
                      <td className="max-w-40 px-2 py-3 wrap-anywhere">
                        <button className="text-left font-semibold text-brand hover:underline" disabled={busy} onClick={() => open(item, "detail")}>{item.company}</button>
                      </td>
                      <td className="max-w-48 px-2 wrap-anywhere">{item.role}</td>
                      <td className="px-2 whitespace-nowrap">{readableDay(item.date)}</td>
                      <td className="max-w-40 px-2 wrap-anywhere">{item.location || "—"}<p className="text-xs text-muted">{item.mode}</p></td>
                      <td className="px-2">
                        <div className="flex items-center gap-2">
                          <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${colors[item.status]}`} />
                          <StatusSelect item={item} disabled={busy} move={move} />
                        </div>
                      </td>
                      <td>
                        <button aria-label={"Actions for " + item.role + " at " + item.company} disabled={busy}
                          className="grid size-10 place-items-center rounded-lg hover:bg-panel"
                          popoverTarget={"actions-" + item.id} onClick={event => {
                            const menu = document.getElementById("actions-" + item.id);
                            if (!menu) return;
                            const rect = event.currentTarget.getBoundingClientRect();
                            menu.style.left = Math.max(4, rect.right - 144) + "px";
                            menu.style.top = (rect.bottom + 110 < innerHeight ? rect.bottom : rect.top - 104) + "px";
                          }}><Ellipsis size={19} /></button>
                        <div id={"actions-" + item.id} popover="auto"
                          className="fixed m-0 w-36 rounded-xl border border-line bg-panel p-1 text-ink shadow-lg">
                          {(["edit", "delete"] as const).map(action => (
                            <button key={action} disabled={busy} className="flex h-11 w-full items-center gap-2 rounded-lg px-3 hover:bg-paper"
                              onClick={event => {
                                event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
                                open(item, action);
                              }}>
                              {action === "edit" ? <><Pencil size={15} />Edit</> : <><Trash2 size={15} />Delete</>}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {pages > 1 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <button className="secondary min-h-11 max-sm:px-3 lg:min-h-0" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
            <span>Page {current} of {pages}</span>
            <button className="secondary min-h-11 max-sm:px-3 lg:min-h-0" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
          </div>
        )}
      </Panel>
    </>
  );
}
