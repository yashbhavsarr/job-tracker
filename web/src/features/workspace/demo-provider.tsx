"use client";

import { createContext, useContext, useSyncExternalStore, useMemo, useState, type ReactNode } from "react";
import type { Application, ApplicationFields, Status } from "@/types/application";
import { dateKey, sampleApplications, updateApplication } from "./demo-data";
import { summarize } from "./metrics";

function useDemoState(today: string) {
  const [records, setRecords] = useState(() => sampleApplications(today));
  const [goal, setGoal] = useState(10);
  const metrics = useMemo(() => summarize(records, today), [records, today]);

  function save(fields: ApplicationFields, id?: string) {
    const item = updateApplication(records.find(record => record.id === id), fields, today);
    setRecords(current => id ? current.map(record => record.id === id ? item : record) : [item, ...current]);
  }

  function move(item: Application, status: Status) {
    if (status !== item.status) save({ ...item, status }, item.id);
  }

  function remove(id: string) {
    setRecords(current => current.filter(item => item.id !== id));
  }

  function reset() {
    setRecords(sampleApplications(today));
    setGoal(10);
  }

  return { records, metrics, today, goal, setGoal, save, move, remove, reset };
}

const Demo = createContext<ReturnType<typeof useDemoState> | null>(null);

export function useDemo() {
  const state = useContext(Demo);
  if (!state) throw new Error("Demo workspace required");
  return state;
}

function Session({ today, children }: { today: string; children: ReactNode }) {
  return <Demo.Provider value={useDemoState(today)}>{children}</Demo.Provider>;
}

function subscribeToDay(refresh: () => void) {
  const timer = setInterval(refresh, 60_000);
  return () => clearInterval(timer);
}

const subscribeOnce = () => () => {};

export function DemoProvider({ children, initialDay }: { children: ReactNode; initialDay: string }) {
  // Render the segment on the server, then align the sample data once to the browser's local day.
  const seed = useSyncExternalStore(subscribeOnce, () => dateKey(new Date()), () => initialDay);
  const today = useSyncExternalStore(subscribeToDay, () => dateKey(new Date()), () => initialDay);
  return <Session key={seed} today={today}>{children}</Session>;
}
