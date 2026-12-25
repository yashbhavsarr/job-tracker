import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmEmail } from "@/features/auth/confirm-email";

export const metadata: Metadata = {
  title: "Confirm email | JobTrack",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function Review({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <ConfirmEmail invalid={!!error} />;
}

export default function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p role="status">Checking confirmation link…</p>}>
      <Review searchParams={searchParams} />
    </Suspense>
  );
}
