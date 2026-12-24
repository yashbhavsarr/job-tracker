"use client";

import { useState } from "react";
import { PageHeader, Panel } from "@/components/workspace";
import { modes, statuses, type Application } from "@/types/application";
import { useDemo } from "@/features/workspace/demo-provider";
import { Search, matches, StatusSelect } from "@/features/applications/controls";
import { Editor } from "@/features/applications/editor";
import { colors } from "@/features/applications/status-colors";
import { Details } from "@/features/applications/details";
import { Confirm } from "@/components/dialog";

const columns = { company: "Company", role: "Role", date: "Date", location: "Location", status: "Status" };
type Column = keyof typeof columns;
const pageSize = 6;
const defaults = { query: "", status: "", location: "", mode: "" };

export default function ApplicationsPage() {
  const { records, remove, move } = useDemo();
  const [filters, setFilters] = useState(defaults);
  const [sort, setSort] = useState<Column>("date");
  const [descending, setDescending] = useState(true);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<"add" | "edit" | "detail" | "delete" | null>(null);
  const [selected, select] = useState<Application>();
  const close = () => setDialog(null);
  const locations = [...new Set(records.map(item => item.location).filter(Boolean))].sort();
  const results = records.filter(item =>
    matches(item, filters.query) && (!filters.status || item.status === filters.status)
    && (!filters.mode || item.mode === filters.mode) && (!filters.location || item.location === filters.location)
  ).sort((a, b) => a[sort].localeCompare(b[sort]) * (descending ? -1 : 1));
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const current = Math.min(page, pages);

  function filter(key: keyof typeof filters, value: string) {
    setFilters({ ...filters, [key]: value });
    setPage(1);
  }

  function dropdown(key: "status" | "location" | "mode", label: string, options: readonly string[]) {
    return (
      <select className="field" aria-label={label} value={filters[key]} onChange={event => filter(key, event.target.value)}>
        <option value="">All {label.toLowerCase()}{key === "status" ? "es" : "s"}</option>
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
    );
  }

  function open(item: Application, action: "detail" | "edit" | "delete") {
    select(item);
    setDialog(action);
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <PageHeader title="Applications" description="Demo workspace · Changes last until refresh." />
        <button className="primary mb-4" onClick={() => setDialog("add")}>Add application</button>
      </div>
      <Panel>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Search query={filters.query} change={value => filter("query", value)} />
          {dropdown("status", "Status", statuses)}
          {dropdown("location", "Location", locations)}
          {dropdown("mode", "Work mode", modes)}
        </div>
        <div className="my-4 flex items-center justify-between text-sm">
          <span role="status">{results.length} records</span>
          <button className="text-brand underline" onClick={() => { setFilters(defaults); setPage(1); }}>Clear filters</button>
        </div>
        {results.length === 0 ? (
          <p className="py-12 text-center text-muted">{records.length ? "No matching applications. Try clearing filters." : "No applications yet. Add a sample role to get started."}</p>
        ) : (
          <div role="region" aria-label="Applications table" tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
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
                {results.slice((current - 1) * pageSize, current * pageSize).map(item => (
                  <tr key={item.id}>
                    <td className="max-w-40 px-2 py-4 wrap-anywhere">
                      <button className="text-left font-semibold text-brand hover:underline" onClick={() => open(item, "detail")}>{item.company}</button>
                    </td>
                    <td className="max-w-48 px-2 wrap-anywhere">{item.role}</td>
                    <td className="px-2 whitespace-nowrap">{item.date}</td>
                    <td className="max-w-40 px-2 wrap-anywhere">{item.location || "—"}<p className="text-xs text-muted">{item.mode}</p></td>
                    <td className="px-2">
                      <div className="flex items-center gap-2">
                        <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${colors[item.status]}`} />
                        <StatusSelect item={item} move={move} />
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <button className="p-2 hover:underline" onClick={() => open(item, "edit")}>Edit</button>
                      <button className="p-2 hover:underline" onClick={() => open(item, "delete")}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <button className="secondary" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
            <span>Page {current} of {pages}</span>
            <button className="secondary" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
          </div>
        )}
      </Panel>
      {dialog === "add" && <Editor close={close} />}
      {dialog === "edit" && <Editor item={selected} close={close} />}
      {dialog === "detail" && selected && <Details item={selected} close={close} edit={() => setDialog("edit")} remove={() => setDialog("delete")} />}
      {dialog === "delete" && selected && (
        <Confirm title="Delete application?" description={selected.role + " at " + selected.company + " will be removed from the demo."}
          action="Delete" close={close} confirm={() => { remove(selected.id); close(); }} />
      )}
    </>
  );
}
