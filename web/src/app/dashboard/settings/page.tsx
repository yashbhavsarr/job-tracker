import { Suspense } from "react";
import { PageHeader, Panel, Skeleton } from "@/components/workspace";
import { SettingsForm } from "@/features/account/settings";
import { readAccount } from "@/server/account";

export default function SettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-48" />}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  const { name, email, provider, goal } = await readAccount();
  return (
    <>
      <PageHeader title="Settings" description="Your personal account and preferences" />
      <div className="grid gap-5 md:grid-cols-2">
        <Panel className="wrap-anywhere">
          <h2 className="text-lg font-semibold">Profile</h2>
          <dl className="my-4 text-sm">
            <dt className="text-muted">Verified email</dt>
            <dd>{email}</dd>
            {provider && <><dt className="mt-3 text-muted">Account provider</dt><dd>{provider}</dd></>}
          </dl>
          <SettingsForm action="profile" saved={name} />
        </Panel>
        <Panel>
          <h2 className="mb-4 text-lg font-semibold">Preferences</h2>
          <SettingsForm action="goal" saved={String(goal ?? "")} />
          <p className="mt-4 text-sm text-muted">Your theme choice stays on this browser.</p>
        </Panel>
      </div>
    </>
  );
}
