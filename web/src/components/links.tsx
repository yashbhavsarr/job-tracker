import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

export function Brand({ href = "#top", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-xl font-bold tracking-tight">
      <span aria-hidden className="flex size-9 items-end justify-center gap-[3px] rounded-xl bg-[#173b31] pb-2">
        {[8, 14, 20].map(height => (
          <span key={height} style={{ height }} className="w-1 rounded-full bg-lime" />
        ))}
      </span>
      <span className={compact ? "sr-only" : ""}>JobTrack</span>
    </Link>
  );
}

export function ActionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-4 rounded-full bg-lime px-6 py-3.5 font-semibold text-[#142f27] hover:bg-[#b5df70]">
      {children}<ArrowRight aria-hidden size={18} />
    </Link>
  );
}
