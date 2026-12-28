"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

export const columns = { company: "Company", role: "Role", date: "Date", location: "Location", status: "Status" };
export type Column = keyof typeof columns;
export const defaults = { query: "", status: "", location: "", mode: "", source: "", currency: "", from: "", to: "" };

function usePreferences() {
  const [filters, setFilters] = useState(defaults);
  const [sort, setSort] = useState<Column>("date");
  const [descending, setDescending] = useState(true);
  const [page, setPage] = useState(1);
  return { filters, setFilters, sort, setSort, descending, setDescending, page, setPage };
}

const Preferences = createContext<ReturnType<typeof usePreferences> | null>(null);

export function ApplicationFiltersProvider({ children }: { children: ReactNode }) {
  return <Preferences.Provider value={usePreferences()}>{children}</Preferences.Provider>;
}

export function useApplicationFilters() {
  const preferences = useContext(Preferences);
  if (!preferences) throw new Error("Workspace required");
  return preferences;
}
