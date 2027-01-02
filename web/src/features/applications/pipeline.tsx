"use client";

import { colors } from "./status-colors";
import { useEffect, useRef, useState } from "react";
import {
  DndContext, pointerWithin, PointerSensor, useSensor, useSensors,
  useDraggable, useDroppable, DragOverlay, type DragEndEvent,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { PageHeader } from "@/components/workspace";
import { statuses, type Status, type ApplicationSummary } from "@/types/application";
import { Search, StatusSelect } from "./controls";
import { matches } from "./filtering";

type PipelineProps = {
  records: ApplicationSummary[];
  move: (item: ApplicationSummary, status: Status) => void;
  open?: (item: ApplicationSummary, action: "detail" | "edit") => void;
  busy?: boolean;
};

type CardProps = Omit<PipelineProps, "records"> & { item: ApplicationSummary };

function Card({ item, move, open, busy }: CardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id, disabled: busy });
  return (
    <article ref={setNodeRef} className={`rounded-xl border border-line bg-panel p-3 shadow-xs ${isDragging ? "opacity-40" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="wrap-anywhere">
          <h3 className="font-semibold">{item.role}</h3>
          <p className="text-sm text-muted">{item.company}</p>
        </div>
        <button {...attributes} {...listeners} disabled={busy} tabIndex={-1} aria-label={"Drag " + item.role}
          className="grid size-11 shrink-0 touch-none cursor-grab place-items-center text-muted sm:size-auto sm:p-1">
          <GripVertical size={18} />
        </button>
      </div>
      <div className="mt-3"><StatusSelect id={"status-" + item.id} item={item} move={move} disabled={busy} /></div>
      {open && (
        <div className="mt-2 flex gap-2 border-t border-line pt-1 text-sm font-medium text-brand">
          <button disabled={busy} className="min-h-11 px-2 underline sm:min-h-0 sm:px-0" aria-label={"View " + item.role + " at " + item.company}
            onClick={() => open(item, "detail")}>View</button>
          <button disabled={busy} className="min-h-11 px-2 underline sm:min-h-0 sm:px-0" aria-label={"Edit " + item.role + " at " + item.company}
            onClick={() => open(item, "edit")}>Edit</button>
        </div>
      )}
    </article>
  );
}

function Column({ status, records, ...actions }: PipelineProps & { status: Status }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section ref={setNodeRef} id={"stage-" + status} tabIndex={-1} aria-label={status + " stage"} className={`min-h-48 sm:min-h-80 w-full min-w-0 shrink-0 snap-start sm:w-64 space-y-3 rounded-card border p-3 ${isOver ? "border-brand bg-line" : "border-line"}`}>
      <h2 className="flex items-center gap-2 text-sm font-semibold"><span className={"size-2.5 rounded-full " + colors[status]} />{status}<span className="ml-auto rounded-md bg-panel px-2 py-1 text-xs text-muted">{records.length}</span></h2>
      {records.map(item => <Card key={item.id} item={item} {...actions} />)}
      {!records.length && <p className="py-8 text-center text-sm text-muted">No cards</p>}
    </section>
  );
}

export function Pipeline({ records, move, open, busy }: PipelineProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<ApplicationSummary>();
  const focusId = useRef<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const visible = records.filter(item => matches(item, query));

  useEffect(() => {
    if (!busy && focusId.current) {
      document.getElementById("status-" + focusId.current)?.focus();
      focusId.current = null;
    }
  }, [busy, records]);

  function drop({ active, over }: DragEndEvent) {
    const status = statuses.find(value => value === over?.id);
    const item = records.find(record => record.id === active.id);
    if (item && status && item.status !== status) move(item, status);
    setActive(undefined);
  }

  return (
    <>
      <PageHeader title="Pipeline" description={(open ? "" : "Demo workspace · ") +
        "Drag cards or choose a status. Scroll sideways for more stages."} />
      <div className="mb-4 grid gap-2 sm:max-w-sm">
        <Search query={query} change={setQuery} />
        <select className="field sm:hidden" aria-label="Jump to stage" defaultValue="" onChange={event => {
          const stage = document.getElementById("stage-" + event.target.value);
          event.target.value = "";
          stage?.focus({ preventScroll: true });
          stage?.scrollIntoView({ block: "nearest", inline: "start", behavior: "instant" });
        }}>
          <option value="" disabled>Jump to stage</option>
          {statuses.map(status => <option key={status} value={status}>
            {status} ({visible.filter(item => item.status === status).length})
          </option>)}
        </select>
      </div>
      {!visible.length && <p role="status" className="mb-4 text-muted">
        {records.length ? "No matching applications." : "No applications yet."}
      </p>}
      <DndContext id={open ? "dashboard-pipeline" : "demo-pipeline"} sensors={sensors}
        collisionDetection={pointerWithin} onDragStart={event => setActive(records.find(item => item.id === event.active.id))}
        onDragEnd={drop} onDragCancel={() => setActive(undefined)}>
        <div role="region" aria-label="Pipeline stages" tabIndex={0} className="flex max-w-full items-start snap-x snap-proximity sm:items-stretch gap-4 overflow-x-auto pb-5 sm:snap-none">
          {statuses.map(status => (
            <Column key={status} status={status} records={visible.filter(item => item.status === status)}
              open={open} busy={busy} move={(item, next) => {
                focusId.current = item.id;
                move(item, next);
              }} />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {active && <div className="max-w-full rounded-xl border border-brand bg-panel p-4 wrap-anywhere shadow-lg">{active.role} · {active.company}</div>}
        </DragOverlay>
      </DndContext>
    </>
  );
}
