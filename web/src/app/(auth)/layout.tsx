import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/links";
import ThemeToggle from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className="shell flex items-center justify-between py-5">
          <Brand href="/" />
          <ThemeToggle />
        </div>
      </header>
      <main className="stage grid flex-1 place-items-center px-4 py-10">
        <div className="w-full max-w-md">
          <nav aria-label="Preview navigation" className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm font-medium text-brand">
            <Link href="/" className="inline-flex items-center gap-2 hover:underline">
              <ArrowLeft size={16} /> Back to home
            </Link>
            <Link href="/demo" className="hover:underline">Explore live demo</Link>
          </nav>
          <div className="rounded-card border border-line bg-panel p-6 shadow-xl shadow-black/5 sm:p-9">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
