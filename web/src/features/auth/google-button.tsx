"use client";

import { Feedback } from "./feedback";
import { useAuthRequest } from "./request";

export function GoogleButton({ enabled, next }: { enabled: boolean; next: string }) {
  const { busy, error, send } = useAuthRequest();
  return (
    <div className="space-y-2">
      <button type="button" disabled={busy || !enabled}
        onClick={() => send("/auth/google", { next }, result => {
          if (result.url) window.location.assign(result.url);
        })}
        className="secondary flex h-12 w-full items-center justify-center gap-3">
        <span aria-hidden className="text-xl font-bold text-brand">G</span>
        {busy ? "Opening Google…" : "Continue with Google"}
      </button>
      {!enabled && <p className="text-center text-sm text-muted">Google sign-in is not configured yet.</p>}
      {error && <Feedback state="error">{error}</Feedback>}
    </div>
  );
}
