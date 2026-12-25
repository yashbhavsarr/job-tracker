"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Feedback } from "@/features/auth/feedback";
import { useAuthRequest } from "@/features/auth/request";
import { accountChange } from "./validation";

export function SetupRetry({ failed }: { failed: boolean }) {
  const { error, busy, send } = useAuthRequest();
  const router = useRouter();
  return (
    <div className="space-y-4">
      <Feedback state="error">{error || (failed ? "Could not load your account." : "Finish setting up your personal workspace.")}</Feedback>
      <button disabled={busy} className="primary" onClick={() => {
        if (failed) router.refresh();
        else void send("/auth/account", { action: "initialize" }, () => router.refresh());
      }}>{busy ? "Retrying…" : "Retry"}</button>
    </div>
  );
}

export function SettingsForm({ action, saved }: { action: "profile" | "goal"; saved: string }) {
  const router = useRouter();
  const { error, busy, send, clearError } = useAuthRequest();
  const [draft, setDraft] = useState(saved);
  const [message, setMessage] = useState("");
  const [invalid, setInvalid] = useState(false);
  const profile = action === "profile";
  const label = profile ? "Display name" : "Weekly application goal";
  const hint = profile ? "Use 1–120 characters without control characters." : "Enter a whole number from 1 to 999.";
  return (
    <form method="post" className="space-y-3" onSubmit={event => {
      event.preventDefault();
      const parsed = accountChange.safeParse(profile ? { action, name: draft } : { action, goal: Number(draft) });
      if (!parsed.success) { setInvalid(true); return; }
      setMessage("");
      void send("/auth/account", parsed.data, () => {
        setDraft(parsed.data.action === "profile" ? parsed.data.name : String(Number(draft)));
        setMessage("Changes saved.");
        router.refresh();
      });
    }}>
      <label className="block text-sm font-medium">{label}
        <input className="field" type={profile ? "text" : "number"} required disabled={busy}
          min={profile ? undefined : 1} max={profile ? undefined : 999} maxLength={profile ? 120 : undefined}
          value={draft} aria-invalid={invalid} aria-describedby={action + "-hint"}
          onChange={event => { setDraft(event.target.value); clearError(); setInvalid(false); setMessage(""); }} />
      </label>
      <p id={action + "-hint"} className="text-xs text-muted">{hint}</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="primary disabled:opacity-60" disabled={busy || draft === saved}>{busy ? "Saving…" : profile ? "Save name" : "Save goal"}</button>
        <button type="button" className="secondary" aria-label={profile ? "Cancel name edit" : "Cancel goal edit"} disabled={busy} onClick={() => {
          setDraft(saved); clearError(); setMessage(""); setInvalid(false);
        }}>Cancel</button>
      </div>
      {invalid ? <Feedback state="error">{hint}</Feedback> : error && draft !== saved ? <Feedback state="error">{error}</Feedback> : message && <Feedback state="success">{message}</Feedback>}
    </form>
  );
}
