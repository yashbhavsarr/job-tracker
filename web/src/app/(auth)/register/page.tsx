import type { Metadata } from "next";
import Link from "next/link";
import { AccountForm } from "@/features/auth/account-form";

export const metadata: Metadata = { title: "Register | JobTrack" };

export default function RegisterPage() {
  return (
    <AccountForm mode="register" title="Create an account" action="Register">
      Already registered? <Link href="/login">Log in</Link>
    </AccountForm>
  );
}
