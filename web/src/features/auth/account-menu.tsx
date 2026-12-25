"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { CircleUserRound } from "lucide-react";
import { announceChange, useAuthRequest } from "./request";
import { Feedback } from "./feedback";

export function AccountMenu({ label }: { label: string }) {
  const { send, busy, error } = useAuthRequest();
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("jobtrack-auth");
    const hide = () => {
      const content = document.getElementById("private-dashboard");
      if (content) content.hidden = true;
    };
    const reload = () => {
      hide();
      window.location.reload();
    };
    const restore = (event: PageTransitionEvent) => { if (event.persisted) reload(); };
    if (channel) channel.onmessage = reload;
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      channel?.close();
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  return (
    <>
      <button aria-label="Account menu" popoverTarget="account-menu" className="grid size-10 place-items-center rounded-full border border-line hover:bg-paper">
        <CircleUserRound aria-hidden size={22} />
      </button>
      <div id="account-menu" ref={menu} popover="auto"
        className="fixed top-16 right-4 left-auto m-0 w-64 max-w-[90vw] rounded-card border border-line bg-panel p-4 text-ink shadow-xl">
        <p className="mb-3 wrap-anywhere font-semibold">{label}</p>
        <Link href="/dashboard" onClick={() => menu.current?.hidePopover()} className="block rounded-lg p-2 hover:bg-paper">Dashboard</Link>
        <Link href="/dashboard/settings" onClick={() => menu.current?.hidePopover()} className="block rounded-lg p-2 hover:bg-paper">Settings</Link>
        <Link href="/dashboard/applications" onClick={() => menu.current?.hidePopover()} className="block rounded-lg p-2 hover:bg-paper">Applications</Link>
        <button type="button" disabled={busy} className="w-full rounded-lg p-2 text-left font-medium text-brand hover:bg-paper"
          onClick={() => send("/auth/logout", {}, result => {
            announceChange();
            window.location.replace(result.next === "/login" ? "/login" : "/login?notice=logout-warning");
          })}>
          {busy ? "Logging out…" : "Log out"}
        </button>
        {error && <Feedback state="error">{error}</Feedback>}
      </div>
    </>
  );
}
