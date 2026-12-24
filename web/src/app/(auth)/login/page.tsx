import type { Metadata } from "next";
import Link from "next/link";
import { AccountForm } from "@/features/auth/account-form";

export const metadata: Metadata = { title: "Log in | JobTrack" };

export default function LoginPage() {
  return (
    <AccountForm mode="login" title="Log in" action="Log in">
      Need an account? <Link href="/register">Register</Link>
    </AccountForm>
  );
}
