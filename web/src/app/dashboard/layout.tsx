import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { Workspace } from "@/features/workspace/workspace";
import { Skeleton } from "@/components/workspace";
import { AccountMenu } from "@/features/auth/account-menu";
import { readAccount } from "@/server/account";
import { requireUser } from "@/server/auth";
import { hasRecovery } from "@/server/recovery";
import { SetupRetry } from "@/features/account/settings";

async function PrivateWorkspace({ children }: { children: ReactNode }) {
  const user = await requireUser();
  if (await hasRecovery(user)) redirect("/reset-password");
  const account = await readAccount();
  return (
    <div id="private-dashboard">
      <Workspace accountMenu={<AccountMenu label={account.name} />}>
        {account.incomplete || account.failed ? <SetupRetry failed={account.failed} /> : children}
      </Workspace>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Skeleton className="h-48" />}>
      <PrivateWorkspace>{children}</PrivateWorkspace>
    </Suspense>
  );
}
