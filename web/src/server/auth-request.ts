import "server-only";

import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import type { SetAllCookies } from "@supabase/ssr";
import { trustedOrigin } from "@/lib/supabase/origin";
import { createSessionClient } from "@/lib/supabase/session";
import { sessionCookies } from "@/lib/supabase/config";

export const authHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
export const oauthDestination = "jobtrack-oauth-next";

export function authResponse(body: { error?: string; next?: string; accepted?: boolean; url?: string }, status = 200) {
  return NextResponse.json(body, { status, headers: authHeaders });
}

export function postOrigin(request: NextRequest) {
  const origin = trustedOrigin(request.nextUrl.origin);
  return request.headers.get("origin") === origin ? origin : null;
}

export async function rateLimited() {
  const store = await cookies();
  const name = "jobtrack-email-cooldown";
  if (store.has(name)) return true;
  store.set(name, "1", { ...sessionCookies, httpOnly: true, maxAge: 60 });
  return false;
}

// Stage SDK writes until the new identity and account have been verified.
export async function pendingSession() {
  const store = await cookies();
  const changes: Parameters<SetAllCookies>[0] = [];
  const client = createSessionClient({
    getAll: () => store.getAll(),
    setAll(cookies) { changes.push(...cookies); },
  });
  return {
    client,
    commit() {
      for (const { name, value, options } of changes) store.set(name, value, options);
    },
  };
}

export async function clearAuthState() {
  const store = await cookies();
  for (const { name } of store.getAll()) {
    if (/^sb-[a-z0-9-]+-auth-token(?:-code-verifier)?(?:\.\d+)?$/.test(name) ||
      name === oauthDestination || name === "jobtrack-recovery") store.delete(name);
  }
}
