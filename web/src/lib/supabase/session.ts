import "server-only";

import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { getSupabaseConfig, sessionCookies } from "./config";

export function createSessionClient(cookies: CookieMethodsServer) {
  const { url, publishableKey } = getSupabaseConfig();
  return createServerClient<Database>(url, publishableKey, { cookies, cookieOptions: sessionCookies });
}

export type SessionClient = ReturnType<typeof createSessionClient>;

export async function verifiedIdentity(client: SessionClient) {
  const { data, error } = await client.auth.getClaims();
  const claims = data?.claims;
  if (error || claims?.role !== "authenticated" || claims.is_anonymous || !claims.sub || !claims.session_id) return null;
  return { id: claims.sub, sessionId: claims.session_id };
}

export async function verifiedAccount(client: SessionClient) {
  const identity = await verifiedIdentity(client);
  if (!identity) return null;
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user?.email_confirmed_at || user.id !== identity.id) return null;
  const name = user.user_metadata?.display_name ?? user.user_metadata?.full_name;
  return {
    ...identity,
    email: user.email ?? "",
    name,
    provider: user.app_metadata?.provider === "google" ? "Google" : user.app_metadata?.provider === "email" ? "Email" : null,
    label: typeof name === "string" && name.trim() ? name.trim().slice(0, 120) : user.email ?? "Account",
    updatedAt: user.updated_at ?? "",
  };
}
