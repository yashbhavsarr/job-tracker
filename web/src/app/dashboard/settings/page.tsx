import { formats } from "@/features/account/export";
import { Suspense } from "react";
import { PageHeader, Panel, Skeleton } from "@/components/workspace";
import { SettingsForm } from "@/features/account/settings";
import { readAccount } from "@/server/account";

import { ReminderSettings } from "@/features/notifications/preferences";
import { readPreferences } from "@/server/notifications";

export default function SettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-48" />}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  const [{ name, email, provider, goal }, preferences] = await Promise.all([readAccount(), readPreferences()]);
  return (
    <>
      <PageHeader title="Settings" description="Your personal account and preferences" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel className="wrap-anywhere">
          <h2 className="text-lg font-semibold">Profile</h2>
          <dl className="my-4 rounded-lg bg-paper p-3 text-sm">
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
      <ReminderSettings saved={preferences} />
      <Panel className="mt-5">
        <h2 className="text-lg font-semibold">Export data</h2>
        <p className="my-3 text-sm text-muted">Downloads include all your records. PDF files, URL parameters and private storage paths are excluded.</p>
        <div className="flex flex-wrap gap-2 text-sm">
          {Object.entries(formats).map(([kind, label]) => (
            <a key={kind} className="secondary" href={"/dashboard/settings/export?kind=" + kind} download>{label} CSV</a>
          ))}
          <a className="primary" href="/dashboard/settings/export?kind=workspace" download>Full workspace JSON</a>
        </div>
      </Panel>
    </>
  );
}
