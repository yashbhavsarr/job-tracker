import type { Metadata } from "next";
import Link from "next/link";
import { AccountForm } from "@/features/auth/account-form";

export const metadata: Metadata = { title: "Recover password | JobTrack" };

export default function RecoveryPage() {
  return (
    <AccountForm mode="recovery" title="Recover your password" action="Send reset link">
      <Link href="/login">Back to login</Link>
    </AccountForm>
  );
}
