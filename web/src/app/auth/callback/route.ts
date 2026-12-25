import { finishSignIn } from "@/server/account";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { trustedOrigin } from "@/lib/supabase/origin";
import { safeReturnPath } from "@/lib/supabase/redirect";
import { verifiedAccount } from "@/lib/supabase/session";
import { authHeaders, oauthDestination, pendingSession } from "@/server/auth-request";
import { clearRecovery } from "@/server/recovery";

export async function GET(request: NextRequest) {
  const origin = trustedOrigin(request.nextUrl.origin);
  if (!origin) return new NextResponse(null, { status: 400, headers: authHeaders });
  const store = await cookies();
  const destination = store.get(oauthDestination)?.value;
  store.delete(oauthDestination);
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const redirect = (path: string) => NextResponse.redirect(new URL(path, origin), { status: 303, headers: authHeaders });
  if (params.has("error")) return redirect("/login?notice=google-cancelled");
  const failure = "/login?notice=google-error";
  if (process.env.GOOGLE_AUTH_ENABLED !== "true" || !destination || !code || code.length > 2048 ||
    params.getAll("code").length !== 1) return redirect(failure);

  try {
    const { client, commit } = await pendingSession();
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    const user = !error && data.session && await verifiedAccount(client);
    if (!user || data.user?.id !== user.id) return redirect(failure);
    await clearRecovery();
    commit();
    return redirect(await finishSignIn(client, user, safeReturnPath(destination)));
  } catch {
    return redirect(failure);
  }
}
