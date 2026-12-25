import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AccountForm } from "@/features/auth/account-form";
import { getAuthenticatedUser } from "@/server/auth";
import { hasRecovery } from "@/server/recovery";

export const metadata: Metadata = { title: "Reset password | JobTrack" };

async function AuthorizedReset() {
  const user = await getAuthenticatedUser();
  if (!user || !await hasRecovery(user)) redirect("/forgot-password");
  return <AccountForm mode="reset" />;
}

export default function ResetPage() {
  return <Suspense fallback={<p role="status">Checking recovery access…</p>}><AuthorizedReset /></Suspense>;
}
