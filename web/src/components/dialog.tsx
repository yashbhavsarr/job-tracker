"use client";

import { useLayoutEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={heading} onCancel={event => { event.preventDefault(); close(); }}
      className="jt-dialog m-auto overflow-y-auto overscroll-contain max-h-[90dvh] w-[min(92vw,40rem)] rounded-card border border-line bg-panel text-ink shadow-xl backdrop:bg-black/50">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-panel px-5 py-3">
        <h2 id={heading} className="text-lg font-semibold wrap-anywhere">{title}</h2>
        <button type="button" aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-paper" onClick={close}><X /></button>
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </dialog>
  );
}

export function Confirm({ title, description, action, close, confirm, busy, error, busyLabel = "Deleting…" }: {
  title: string; description: string; action: string; close: () => void; confirm: () => void; busy?: boolean; error?: string; busyLabel?: string;
}) {
  return (
    <Dialog title={title} close={close}>
      <p className="text-muted wrap-anywhere">{description}</p>
      {error && <p role="alert" className="mt-3">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button className="secondary" disabled={busy} onClick={close}>Cancel</button>
        <button className="rounded-full bg-red-700 px-5 py-2 text-white" disabled={busy} onClick={confirm}>{busy ? busyLabel : action}</button>
      </div>
    </Dialog>
  );
}
