"use client";

import { ApplicationManager } from "@/features/applications/manager";
import { useDemo } from "@/features/workspace/demo-provider";

export default function ApplicationsPage() {
  const { records, today, remove, move, save } = useDemo();
  return (
    <ApplicationManager demo records={records} today={today}
      load={id => records.find(record => record.id === id) ?? null}
      mutate={input => {
        if (input.action === "save") save(input.fields, input.id);
        if (input.action === "delete") remove(input.id);
        if (input.action === "move") {
          const item = records.find(record => record.id === input.id);
          if (item) move(item, input.status);
        }
        return {};
      }} />
  );
}
