import type { ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";

export function PageHeader({ title, description }: { title: string; description: string }) {
  return (
    <header className="mb-4">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-muted">{description}</p>
    </header>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-card border border-line bg-panel p-3 shadow-xs sm:p-4 ${className}`}>
      {children}
    </section>
  );
}

export function EmptyState({ icon: Icon, title, description }: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <Panel className="grid justify-items-center gap-3 py-10 text-center">
      <Icon className="text-brand" size={36} />
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="max-w-md text-muted">{description}</p>
      <Link href="/demo" className="rounded-full bg-lime px-5 py-3 font-medium text-[#173b31]">
        Back to overview
      </Link>
    </Panel>
  );
}

export function Skeleton({ className }: { className: string }) {
  return <div aria-hidden className={`rounded-card bg-line motion-safe:animate-pulse ${className}`} />;
}
