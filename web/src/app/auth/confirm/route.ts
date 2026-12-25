import { finishSignIn } from "@/server/account";
import { NextResponse, type NextRequest } from "next/server";
import { trustedOrigin } from "@/lib/supabase/origin";
import { safeReturnPath } from "@/lib/supabase/redirect";
import { createClient } from "@/lib/supabase/server";
import { verifiedAccount } from "@/lib/supabase/session";
import { authHeaders, authResponse, pendingSession, postOrigin } from "@/server/auth-request";
import { clearRecovery, grantRecovery, recoveryConfigured } from "@/server/recovery";

export function GET(request: NextRequest) {
  const origin = trustedOrigin(request.nextUrl.origin);
  if (!origin) return new NextResponse(null, { status: 400, headers: authHeaders });
  // Browsers carry the fragment across this redirect. The server never sees it.
  const path = request.nextUrl.search ? "/verify-email?error=invalid" : "/verify-email";
  return NextResponse.redirect(new URL(path, origin), { status: 303, headers: authHeaders });
}

export async function POST(request: NextRequest) {
  if (!postOrigin(request)) return new NextResponse(null, { status: 403, headers: authHeaders });
  const input = await request.json().catch(() => null);
  const next = safeReturnPath(input?.next);
  const recovery = input?.type === "recovery";
  if ((!recovery && input?.type !== "email") || typeof input.token_hash !== "string" ||
    !/^[a-zA-Z0-9_-]{32,128}$/.test(input.token_hash) ||
    (input.next != null && (recovery || input.next !== next))) {
    return authResponse({ error: "invalid" }, 400);
  }

  try {
    if (recovery && !recoveryConfigured()) return authResponse({ error: "unavailable" }, 503);
    const current = await verifiedAccount(await createClient());
    const { client, commit } = await pendingSession();
    const { data, error } = await client.auth.verifyOtp({
      type: recovery ? "recovery" : "email", token_hash: input.token_hash,
    });
    if (error || !data.session) return authResponse({ error: "invalid" }, 400);
    const user = await verifiedAccount(client);
    if (!user || user.id !== data.user?.id) return authResponse({ error: "invalid" }, 400);
    if (current && current.id !== user.id) return authResponse({ error: "account" }, 409);
    if (recovery) await grantRecovery(user);
    else await clearRecovery();
    commit();
    return authResponse({ next: recovery ? "/reset-password" : await finishSignIn(client, user, next) });
  } catch {
    return authResponse({ error: "unavailable" }, 503);
  }
}
