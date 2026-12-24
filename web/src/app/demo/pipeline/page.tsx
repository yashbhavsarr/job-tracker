"use client";

import { useState } from "react";
import { DndContext, pointerWithin, PointerSensor, useSensor, useSensors, useDraggable, useDroppable, DragOverlay, type DragEndEvent } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { PageHeader } from "@/components/workspace";
import { Search, StatusSelect, matches } from "@/features/applications/controls";
import { useDemo } from "@/features/workspace/demo-provider";
import { statuses, type Status, type Application } from "@/types/application";

function Card({ item }: { item: Application }) {
  const { move } = useDemo();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id });
  return (
    <article ref={setNodeRef} className={`rounded-xl border border-line bg-panel p-3 ${isDragging ? "opacity-40" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="wrap-anywhere">
          <h3 className="font-semibold">{item.role}</h3>
          <p className="text-sm text-muted">{item.company}</p>
        </div>
        <button {...attributes} {...listeners} tabIndex={-1} aria-label={"Drag " + item.role} className="touch-none cursor-grab p-1 text-muted">
          <GripVertical size={18} />
        </button>
      </div>
      <div className="mt-3"><StatusSelect item={item} move={move} /></div>
    </article>
  );
}

function Column({ status, items }: { status: Status; items: Application[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section ref={setNodeRef} className={`min-h-80 w-64 shrink-0 space-y-3 rounded-card border p-3 ${isOver ? "border-brand bg-line" : "border-line"}`}>
      <h2 className="flex justify-between font-semibold">{status}<span className="text-muted">{items.length}</span></h2>
      {items.map(item => <Card key={item.id} item={item} />)}
      {!items.length && <p className="py-8 text-center text-sm text-muted">No cards</p>}
    </section>
  );
}

export default function PipelinePage() {
  const { records, move } = useDemo();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<Application>();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const visible = records.filter(item => matches(item, query));

  function drop({ over }: DragEndEvent) {
    const status = statuses.find(value => value === over?.id);
    if (active && status) move(active, status);
    setActive(undefined);
  }

  return (
    <>
      <PageHeader title="Pipeline" description="Demo workspace · Drag cards or choose a status. Scroll sideways for more stages." />
      <div className="mb-5 max-w-sm"><Search query={query} change={setQuery} /></div>
      {!visible.length && <p role="status" className="mb-4 text-muted">No matching applications.</p>}
      <DndContext id="demo-pipeline" sensors={sensors} collisionDetection={pointerWithin} onDragStart={event => setActive(records.find(item => item.id === event.active.id))}
        onDragEnd={drop} onDragCancel={() => setActive(undefined)}>
        <div role="region" aria-label="Pipeline stages" tabIndex={0} className="flex gap-4 overflow-x-auto pb-5">
          {statuses.map(status => <Column key={status} status={status} items={visible.filter(item => item.status === status)} />)}
        </div>
        <DragOverlay dropAnimation={null}>
          {active && <div className="rounded-xl border border-brand bg-panel p-4 shadow-lg">{active.role} · {active.company}</div>}
        </DragOverlay>
      </DndContext>
    </>
  );
}
