import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountForm } from "@/features/auth/account-form";
import { safeReturnPath } from "@/lib/supabase/redirect";

export const metadata: Metadata = { title: "Log in | JobTrack" };

async function Login({ searchParams }: { searchParams: Promise<{ next?: string; notice?: string }> }) {
  const { next, notice } = await searchParams;
  return <AccountForm mode="login" next={safeReturnPath(next ?? null)} notice={notice} google={process.env.GOOGLE_AUTH_ENABLED === "true"} />;
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; notice?: string }> }) {
  return <Suspense fallback={<p role="status">Loading login…</p>}><Login searchParams={searchParams} /></Suspense>;
}
