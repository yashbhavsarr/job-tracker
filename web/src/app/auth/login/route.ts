import { finishSignIn } from "@/server/account";
import type { NextRequest } from "next/server";
import { schemas } from "@/features/auth/validation";
import { safeReturnPath } from "@/lib/supabase/redirect";
import { verifiedAccount } from "@/lib/supabase/session";
import { authResponse, pendingSession, postOrigin } from "@/server/auth-request";
import { clearRecovery } from "@/server/recovery";

export async function POST(request: NextRequest) {
  if (!postOrigin(request)) return authResponse({ error: "Request denied." }, 403);
  const input = await request.json().catch(() => null);
  const parsed = schemas.login.safeParse(input);
  if (!parsed.success || !parsed.data.email || !parsed.data.password) {
    return authResponse({ error: "Enter a valid email and password." }, 400);
  }

  try {
    const { client, commit } = await pendingSession();
    const { error, data } = await client.auth.signInWithPassword({
      email: parsed.data.email, password: parsed.data.password,
    });
    if (error?.status === 429) return authResponse({ error: "Too many attempts. Wait before trying again." }, 429);
    if (error && error.code !== "invalid_credentials" && error.code !== "email_not_confirmed") {
      return authResponse({ error: "Login is unavailable. Try again later." }, 503);
    }
    const user = data.session && await verifiedAccount(client);
    if (!user || user.id !== data.user?.id) {
      return authResponse({ error: "Check your email and password, and confirm your email before logging in." }, 401);
    }
    await clearRecovery();
    commit();
    return authResponse({ next: await finishSignIn(client, user, safeReturnPath(input.next)) });
  } catch {
    return authResponse({ error: "Login is unavailable. Try again later." }, 503);
  }
}
