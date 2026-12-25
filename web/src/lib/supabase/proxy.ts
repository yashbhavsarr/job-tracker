import { NextResponse, type NextRequest } from "next/server";
import type { SetAllCookies } from "@supabase/ssr";
import { loginPath, safeReturnPath } from "./redirect";
import { createSessionClient, verifiedAccount, verifiedIdentity } from "./session";
import { trustedOrigin } from "./origin";

export async function updateSession(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const protectedPage = path === "/dashboard" || path.startsWith("/dashboard/") || path === "/reset-password";
  const hasCookie = request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token(?:\.\d+)?$/.test(name));
  if (!protectedPage && !hasCookie) return NextResponse.next();

  const changes: Parameters<SetAllCookies>[0] = [];
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  let authenticated = false;

  try {
    const client = createSessionClient({
      getAll: () => request.cookies.getAll(),
      setAll(cookies, cacheHeaders) {
        for (const cookie of cookies) {
          request.cookies.set(cookie.name, cookie.value);
          changes.push(cookie);
        }
        for (const [name, value] of Object.entries(cacheHeaders)) headers.set(name, value);
      },
    });
    const check = path === "/login" || path === "/register" ? verifiedAccount : verifiedIdentity;
    authenticated = (await check(client)) !== null;
  } catch {
    // A failed identity check must never grant access.
  }

  let destination: string | undefined;
  if (protectedPage && !authenticated) {
    destination = path === "/reset-password" ? "/forgot-password" : loginPath(path);
  } else if (authenticated && (path === "/login" || path === "/register")) {
    destination = safeReturnPath(request.nextUrl.searchParams.get("next"));
  }
  const origin = trustedOrigin(request.nextUrl.origin);
  const response = destination
    ? origin ? NextResponse.redirect(new URL(destination, origin), 303) : new NextResponse(null, { status: 400 })
    : NextResponse.next(changes.length ? { request } : undefined);

  for (const { name, value, options } of changes) response.cookies.set(name, value, options);
  headers.forEach((value, name) => response.headers.set(name, value));
  return response;
}
