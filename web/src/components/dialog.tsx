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
    <dialog ref={ref} aria-labelledby={heading} onCancel={close}
      className="m-auto max-h-[90dvh] w-[min(92vw,40rem)] rounded-card bg-panel text-ink shadow-xl backdrop:bg-black/50">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-panel px-5 py-3">
        <h2 id={heading} className="text-xl font-semibold">{title}</h2>
        <button type="button" aria-label="Close" className="grid size-10 shrink-0 place-items-center" onClick={close}><X /></button>
      </header>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

export function Confirm({ title, description, action, close, confirm }: {
  title: string; description: string; action: string; close: () => void; confirm: () => void;
}) {
  return (
    <Dialog title={title} close={close}>
      <p className="text-muted">{description}</p>
      <div className="mt-5 flex justify-end gap-3">
        <button className="secondary" onClick={close}>Cancel</button>
        <button className="rounded-full bg-red-700 px-5 py-2 text-white" onClick={confirm}>{action}</button>
      </div>
    </Dialog>
  );
}
