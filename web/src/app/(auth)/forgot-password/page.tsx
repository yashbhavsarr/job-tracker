import type { Metadata } from "next";
import { AccountForm } from "@/features/auth/account-form";

export const metadata: Metadata = { title: "Recover password | JobTrack" };

export default function RecoveryPage() {
  return <AccountForm mode="recovery" />;
}
