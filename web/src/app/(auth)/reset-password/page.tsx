import type { Metadata } from "next";
import Link from "next/link";
import { AccountForm } from "@/features/auth/account-form";

export const metadata: Metadata = { title: "Reset password | JobTrack" };

export default function ResetPage() {
  return (
    <AccountForm mode="reset" title="Reset your password" action="Update password">
      <Link href="/login">Back to login</Link>
    </AccountForm>
  );
}
