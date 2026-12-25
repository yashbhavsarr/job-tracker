import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { getSupabaseConfig, sessionCookies } from "@/lib/supabase/config";
import { safeReturnPath } from "@/lib/supabase/redirect";
import { authResponse, oauthDestination, pendingSession, postOrigin } from "@/server/auth-request";

export async function POST(request: NextRequest) {
  const origin = postOrigin(request);
  if (!origin) return authResponse({ error: "Request denied." }, 403);
  const unavailable = "Google sign-in is unavailable. Use email instead.";
  if (process.env.GOOGLE_AUTH_ENABLED !== "true") return authResponse({ error: unavailable }, 503);
  const input = await request.json().catch(() => null);
  try {
    const { client, commit } = await pendingSession();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: origin + "/auth/callback", scopes: "openid email profile", skipBrowserRedirect: true },
    });
    const url = data.url && URL.parse(data.url);
    if (error || !url || url.origin !== getSupabaseConfig().url || url.pathname !== "/auth/v1/authorize") {
      return authResponse({ error: unavailable }, 503);
    }
    (await cookies()).set(oauthDestination, safeReturnPath(input?.next), {
      ...sessionCookies, httpOnly: true, maxAge: 600,
    });
    commit();
    return authResponse({ url: url.href });
  } catch {
    return authResponse({ error: unavailable }, 503);
  }
}
