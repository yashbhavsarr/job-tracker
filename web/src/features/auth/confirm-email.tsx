"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { signedInPath } from "@/lib/supabase/redirect";
import { announceChange } from "./request";
import { Feedback } from "./feedback";

const subscribe = () => () => {};

export function ConfirmEmail({ invalid }: { invalid: boolean }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  return ready ? <Review invalid={invalid} /> : <p role="status">Checking confirmation link…</p>;
}

function Review({ invalid }: { invalid: boolean }) {
  const pending = useRef<URLSearchParams | null>(null);
  const [error, setError] = useState(invalid ? "invalid" : "");
  const [recovery] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pending.current || invalid) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(window.history.state, "", window.location.pathname);
    if (!params.has("token_hash") || ["token_hash", "type", "next"].some(key => params.getAll(key).length > 1)) {
      window.location.replace("/verify-email?error=invalid");
      return;
    }
    pending.current = params;

  }, [invalid]);

  async function confirm() {
    const params = pending.current;
    if (!params || busy) return;
    setBusy(true);
    try {
      const response = await fetch("/auth/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token_hash: params.get("token_hash"), type: params.get("type"), next: params.get("next"),
        }),
      });
      const result: { next?: string; error?: string } = await response.json();
      if (response.ok && result.next) {
        announceChange();
        window.location.replace(result.next === "/reset-password" ? result.next : signedInPath(result.next));
        return;
      }
      setError(result.error === "invalid" || result.error === "account" ? result.error : "unavailable");
    } catch {
      setError("unavailable");
    } finally {
      pending.current = null;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">{error ? "Unable to verify link" : recovery ? "Confirm password recovery" : "Confirm your email"}</h1>
      {error ? (
        <>
          <Feedback state="error">
            {error === "account" ? "This link belongs to another account. Sign out and request a new link." : error === "unavailable"
              ? "Verification is unavailable right now. Try opening the email link again later."
              : "This link is invalid, expired or already used. Open the latest email or request a new link."}
          </Feedback>
          <Link href="/forgot-password" className="inline-block font-semibold text-brand hover:underline">Request a password reset</Link>
          <Link href="/register" className="block font-semibold text-brand hover:underline">Back to registration</Link>
        </>
      ) : (
        <>
          <p className="text-muted">{recovery ? "Continue only if you requested a password reset. You can then choose a new password." : "Continue only if you requested a JobTrack account. Confirming opens your personal workspace."}</p>
          <button type="button" disabled={busy} onClick={confirm} className="primary h-12 w-full disabled:opacity-60">
            {busy ? "Confirming…" : recovery ? "Continue to reset password" : "Confirm email"}
          </button>
        </>
      )}
    </div>
  );
}
