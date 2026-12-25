import Link from "next/link";
import { BriefcaseBusiness } from "lucide-react";
import { PageHeader, Panel } from "@/components/workspace";
import { readAccount } from "@/server/account";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const account = await readAccount();
  return (
    <div className="wrap-anywhere">
      <PageHeader title={(welcome === "1" ? "Welcome, " : "Hello, ") + account.name} description="Your personal workspace" />
      <Panel className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Weekly application goal</h2>
          <p className="text-2xl font-semibold">{account.goal}</p>
        </div>
        <Link href="/dashboard/settings" className="text-sm font-semibold text-brand underline">Adjust goal</Link>
      </Panel>
      <Panel className="grid justify-items-center gap-3 py-14 text-center">
        <BriefcaseBusiness aria-hidden size={34} className="text-brand" />
        <h2 className="text-xl font-semibold">No applications yet</h2>
        <p className="max-w-md text-sm text-muted">Personal application tracking is coming soon. Explore sample records in the public demo.</p>
        <Link href="/demo" className="primary mt-2">Explore demo</Link>
      </Panel>
    </div>
  );
}
