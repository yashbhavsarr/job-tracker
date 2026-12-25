"use client";

import { useRef, useState } from "react";

type Result = { error?: string; accepted?: boolean; next?: string; url?: string };

export function announceChange() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel("jobtrack-auth");
  channel.postMessage("changed");
  channel.close();
}

export function useAuthRequest() {
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(path: string, input: object, success: (result: Result) => void) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input), cache: "no-store",
      });
      const result: Result = await response.json();
      if (result.error) setError(result.error);
      else if (response.ok) success(result);
      else setError("Unable to complete the request. Try again.");
    } catch {
      setError("Unable to reach JobTrack. Check your connection and try again.");
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  return { send, busy, error, clearError: () => setError("") };
}
