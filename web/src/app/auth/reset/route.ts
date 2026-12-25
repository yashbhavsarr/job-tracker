import type { NextRequest } from "next/server";
import { schemas } from "@/features/auth/validation";
import { createClient } from "@/lib/supabase/server";
import { verifiedAccount } from "@/lib/supabase/session";
import { authResponse, clearAuthState, postOrigin } from "@/server/auth-request";
import { hasRecovery } from "@/server/recovery";

export async function POST(request: NextRequest) {
  if (!postOrigin(request)) return authResponse({ error: "Request denied." }, 403);
  const parsed = schemas.reset.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !parsed.data.password) return authResponse({ error: "Check the password requirements and matching fields." }, 400);

  const invalid = "Your recovery session is invalid or expired. Request a new link.";
  try {
    const client = await createClient({ writable: true });
    const user = await verifiedAccount(client);
    if (!user || !await hasRecovery(user)) return authResponse({ error: invalid }, 403);

    const { error } = await client.auth.updateUser({ password: parsed.data.password });
    if (error) {
      if (error.code === "same_password") return authResponse({ error: "Choose a different password." }, 400);
      if (error.code === "weak_password") return authResponse({ error: "Choose a stronger password." }, 400);
      if (error.status === 401 || error.status === 403) return authResponse({ error: invalid }, 403);
      return authResponse({ error: "Password update failed. Try again or request a new link." }, 400);
    }

    let warning = false;
    try {
      const result = await client.auth.signOut({ scope: "global" });
      warning = !!result.error;
    } catch {
      warning = true;
    }
    await clearAuthState();
    return authResponse({ next: warning ? "/login?notice=reset-warning" : "/login?notice=reset" });
  } catch {
    return authResponse({ error: "Unable to verify your recovery session. Request a new link." }, 503);
  }
}
