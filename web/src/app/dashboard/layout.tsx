import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { WorkspaceSearch } from "@/features/workspace/search";
import { Workspace } from "@/features/workspace/workspace";
import { Skeleton } from "@/components/workspace";
import { AccountMenu } from "@/features/auth/account-menu";
import { readAccount } from "@/server/account";
import { requireUser } from "@/server/auth";
import { hasRecovery } from "@/server/recovery";
import { SetupRetry } from "@/features/account/settings";

import { NotificationBell } from "@/features/notifications/centre";
import { readNotifications } from "@/server/notifications";

async function Bell() {
  return <NotificationBell data={await readNotifications()} />;
}

async function PrivateWorkspace({ children }: { children: ReactNode }) {
  const user = await requireUser();
  if (await hasRecovery(user)) redirect("/reset-password");
  const account = await readAccount();
  return (
    <div id="private-dashboard">
      <Workspace owner={user.id} notifications={<><WorkspaceSearch /><Suspense fallback={<Skeleton className="size-10" />}><Bell /></Suspense></>}
        accountMenu={<AccountMenu label={account.name} />}>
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
