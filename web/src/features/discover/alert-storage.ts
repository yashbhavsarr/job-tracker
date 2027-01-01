"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { parseAlerts, type AlertState } from "./alerts";

const eventName = "jobtrack-alerts-changed";
const empty = () => "{}";
export function alertKey(owner: string) { return "jobtrack:job-alerts:v1:" + owner; }
function subscribe(callback: () => void) {
  window.addEventListener(eventName, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(eventName, callback); window.removeEventListener("storage", callback); };
}
function subscribeClock(callback: () => void) {
  const timer = window.setInterval(callback, 30000);
  window.addEventListener("focus", callback);
  return () => { window.clearInterval(timer); window.removeEventListener("focus", callback); };
}
const minute = () => Math.floor(Date.now() / 30000) * 30000;
const serverClock = () => 0;
export function useAlertClock() { return useSyncExternalStore(subscribeClock, minute, serverClock); }

export function useAlertStorage(owner: string) {
  const key = alertKey(owner);
  const raw = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key) ?? "{}"; } catch { return "{}"; }
  }, empty);
  const state = useMemo(() => parseAlerts(raw), [raw]);
  const [error, setError] = useState("");
  const update = useCallback(async (transform: (current: AlertState) => AlertState) => {
    function write() {
      const current = parseAlerts(localStorage.getItem(key) ?? "{}");
      const next = transform(current);
      if (next === current) return;
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event(eventName));
    }
    try {
      // Modern browsers serialize merging and user actions across tabs. The
      // synchronous fallback is best-effort on browsers without Web Locks.
      if (navigator.locks) await navigator.locks.request(key, write);
      else write();
      setError("");
      return true;
    } catch { setError("Could not save job alerts in this browser. Check browser storage and try again."); return false; }
  }, [key]);
  return { state, update, error };
}
