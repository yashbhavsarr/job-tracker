import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authResponse, clearAuthState, postOrigin } from "@/server/auth-request";

export async function POST(request: NextRequest) {
  if (!postOrigin(request)) return authResponse({ error: "Request denied." }, 403);
  let failed = false;
  try {
    const client = await createClient({ writable: true });
    const { error } = await client.auth.signOut({ scope: "local" });
    failed = !!error;
  } catch {
    failed = true;
  }
  await clearAuthState();
  return authResponse({ next: failed ? "/login?notice=logout-warning" : "/login" });
}
