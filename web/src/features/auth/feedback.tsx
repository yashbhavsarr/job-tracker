import type { ReactNode } from "react";
import { CheckCircle, CircleAlert, Info, LoaderCircle } from "lucide-react";

const icons = { info: Info, loading: LoaderCircle, success: CheckCircle, error: CircleAlert };

export function Feedback({ state, children }: { state: keyof typeof icons; children: ReactNode }) {
  const Icon = icons[state];
  return (
    <div role={state === "error" ? "alert" : "status"} className="flex gap-2 rounded-xl bg-paper p-3 text-sm text-muted">
      <Icon aria-hidden size={18} className="mt-0.5 shrink-0 text-brand" />
      {children}
    </div>
  );
}
