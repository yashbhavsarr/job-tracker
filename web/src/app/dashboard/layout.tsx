import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/links";
import ThemeToggle from "@/components/theme-toggle";
import { Skeleton } from "@/components/workspace";
import { AccountMenu } from "@/features/auth/account-menu";
import { readAccount } from "@/server/account";
import { requireUser } from "@/server/auth";
import { hasRecovery } from "@/server/recovery";
import { SetupRetry } from "@/features/account/settings";

async function Workspace({ children }: { children: ReactNode }) {
  const user = await requireUser();
  if (await hasRecovery(user)) redirect("/reset-password");
  const account = await readAccount();
  return (
    <div id="private-dashboard">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <Brand href="/" />
        <nav aria-label="Personal workspace" className="order-last flex w-full gap-5 text-sm font-medium text-brand sm:order-none sm:w-auto">
          <Link href="/dashboard" className="hover:underline">Overview</Link>
          <Link href="/dashboard/settings" className="hover:underline">Settings</Link>
        </nav>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <AccountMenu label={account.name} />
        </div>
      </header>
      {account.incomplete || account.failed ? <SetupRetry failed={account.failed} /> : children}
    </div>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <main className="shell max-w-4xl py-8">
      <Suspense fallback={<Skeleton className="h-48" />}>
        <Workspace>{children}</Workspace>
      </Suspense>
    </main>
  );
}
