import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { verifiedAccount } from "@/lib/supabase/session";
import { loginPath } from "@/lib/supabase/redirect";

export const getAccountContext = cache(async () => {
  // Pages can start rendering independently of their layout.
  await connection();
  try {
    const client = await createClient();
    const user = await verifiedAccount(client);
    return user ? { user, client } : null;
  } catch {
    return null;
  }
});

export async function getAuthenticatedUser() {
  return (await getAccountContext())?.user ?? null;
}

export async function requireAccountContext() {
  const context = await getAccountContext();
  if (!context) redirect(loginPath("/dashboard"));
  return context;
}

export async function requireUser() {
  return (await requireAccountContext()).user;
}
